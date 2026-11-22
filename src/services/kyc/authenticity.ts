import type {
  AuthenticityStatus,
  DetectedDocumentType,
  DocumentTypeStatus,
  KycDocumentType,
} from "./types";

export interface AuthenticityCheckInput {
  submissionId: string;
  userId: string;
  selectedDocumentType: KycDocumentType;
  detectedDocumentType: DetectedDocumentType;
  documentTypeStatus: DocumentTypeStatus;
}

export interface AuthenticityCheckResult {
  status: AuthenticityStatus;
  provider: string;
  reference: string | null;
  checkedAt: string | null;
  notes: string;
  unavailableReason?: string;
}

export interface KycAuthenticityProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  verify(input: AuthenticityCheckInput): Promise<AuthenticityCheckResult>;
}

/**
 * Default prototype / no-registry provider.
 * Strictly avoids fabricating NIMC / NIS authenticity verification.
 */
export class UnconfiguredAuthenticityProvider implements KycAuthenticityProvider {
  readonly providerName = "none";

  isConfigured(): boolean {
    return false;
  }

  async verify(): Promise<AuthenticityCheckResult> {
    return {
      status: "pending_authenticity_check",
      provider: "none",
      reference: null,
      checkedAt: null,
      notes:
        "Identity authenticity check is pending: no authorized verification registry provider is configured in this environment. Document type matching does not establish document authenticity.",
    };
  }
}

/**
 * Authorized external provider adapter (e.g. SmileID / Dojah / Youverify / approved NIMC gateway).
 * Requires explicit env vars (`KYC_AUTHENTICITY_PROVIDER=external_http`,
 * `KYC_AUTHENTICITY_ENDPOINT`, `KYC_AUTHENTICITY_API_KEY`).
 * Degrades cleanly to `pending_authenticity_check` if the external service is unreachable.
 */
export class ExternalHttpAuthenticityProvider implements KycAuthenticityProvider {
  readonly providerName: string;

  constructor(
    private readonly endpoint: string,
    private readonly apiKey: string,
    providerLabel?: string
  ) {
    this.providerName = providerLabel?.trim() || "authorized_external_provider";
  }

  isConfigured(): boolean {
    return Boolean(this.endpoint && this.apiKey);
  }

  async verify(input: AuthenticityCheckInput): Promise<AuthenticityCheckResult> {
    if (!this.isConfigured()) {
      return {
        status: "pending_authenticity_check",
        provider: this.providerName,
        reference: null,
        checkedAt: null,
        notes: "Authorized authenticity provider credentials are missing.",
        unavailableReason: "missing_credentials",
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          submissionId: input.submissionId,
          userId: input.userId,
          selectedDocumentType: input.selectedDocumentType,
          detectedDocumentType: input.detectedDocumentType,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        return {
          status: "pending_authenticity_check",
          provider: this.providerName,
          reference: null,
          checkedAt: null,
          notes: `Authenticity verification provider returned HTTP ${res.status}. Submission kept pending manual/retry verification.`,
          unavailableReason: `http_${res.status}`,
        };
      }

      const payload = (await res.json()) as {
        verified?: boolean;
        failed?: boolean;
        reference?: string;
        notes?: string;
      };

      const checkedAt = new Date().toISOString();
      if (payload.verified === true && payload.failed !== true) {
        return {
          status: "authenticity_verified",
          provider: this.providerName,
          reference:
            typeof payload.reference === "string" ? payload.reference : null,
          checkedAt,
          notes:
            typeof payload.notes === "string" && payload.notes.trim()
              ? payload.notes.trim()
              : "Identity authenticity verified by authorized provider.",
        };
      }

      if (payload.failed === true) {
        return {
          status: "authenticity_failed",
          provider: this.providerName,
          reference:
            typeof payload.reference === "string" ? payload.reference : null,
          checkedAt,
          notes:
            typeof payload.notes === "string" && payload.notes.trim()
              ? payload.notes.trim()
              : "Identity authenticity check failed with authorized provider.",
        };
      }

      return {
        status: "pending_authenticity_check",
        provider: this.providerName,
        reference:
          typeof payload.reference === "string" ? payload.reference : null,
        checkedAt,
        notes:
          typeof payload.notes === "string" && payload.notes.trim()
            ? payload.notes.trim()
            : "Authorized provider returned an inconclusive result; authenticity check remains pending.",
      };
    } catch {
      return {
        status: "pending_authenticity_check",
        provider: this.providerName,
        reference: null,
        checkedAt: null,
        notes:
          "Authorized authenticity provider was temporarily unavailable or timed out. Authenticity remains pending.",
        unavailableReason: "provider_unreachable",
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function resolveAuthenticityProvider(
  override?: KycAuthenticityProvider
): KycAuthenticityProvider {
  if (override) {
    return override;
  }

  const mode = (process.env.KYC_AUTHENTICITY_PROVIDER || "none")
    .trim()
    .toLowerCase();
  const endpoint = process.env.KYC_AUTHENTICITY_ENDPOINT?.trim() || "";
  const apiKey = process.env.KYC_AUTHENTICITY_API_KEY?.trim() || "";
  const label = process.env.KYC_AUTHENTICITY_PROVIDER_LABEL?.trim();

  if (mode === "external_http" && endpoint && apiKey) {
    return new ExternalHttpAuthenticityProvider(endpoint, apiKey, label);
  }

  return new UnconfiguredAuthenticityProvider();
}

export async function runAuthenticityStage(params: {
  input: AuthenticityCheckInput;
  provider?: KycAuthenticityProvider;
}): Promise<AuthenticityCheckResult> {
  // Never attempt registry authenticity verification for mismatched, unreadable,
  // or flagged uploads — Stage 1 & Stage 2 must be clean first.
  if (params.input.documentTypeStatus !== "matched") {
    return {
      status: "pending_authenticity_check",
      provider: params.provider?.isConfigured()
        ? params.provider.providerName
        : "none",
      reference: null,
      checkedAt: null,
      notes:
        "Authenticity verification was not executed because document type detection did not produce a clean match.",
    };
  }

  const provider = resolveAuthenticityProvider(params.provider);
  return provider.verify(params.input);
}
