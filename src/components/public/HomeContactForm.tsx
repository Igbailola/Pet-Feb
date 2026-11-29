"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown } from "lucide-react";

export function HomeContactForm() {
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    zip: "",
    serviceOption: "",
    message: "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="bg-white rounded-[20px] sm:rounded-[24px] p-4 sm:p-10 lg:p-12 shadow-sm text-gray-900">
      {submitted ? (
        <div className="text-center py-12 space-y-4">
          <div className="w-16 h-16 rounded-full bg-[#E8F3DA] text-[#3F6B1A] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8 text-[#7BB042]" />
          </div>
          <h3 className="font-heading font-bold text-2xl text-gray-950">
            Thank You for Contacting Pet-Feb
          </h3>
          <p className="text-sm text-gray-600 max-w-md mx-auto">
            Your consultation request has been received. Our certified solar engineering team will review your specifications and contact you shortly.
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setFormData({
                fullName: "",
                email: "",
                phone: "",
                address: "",
                city: "",
                zip: "",
                serviceOption: "",
                message: "",
              });
            }}
            className="mt-4 px-6 py-2.5 rounded-xl text-xs font-bold bg-[#47701E] text-white hover:bg-[#3B5E18] transition cursor-pointer min-h-[44px]"
          >
            Send Another Message
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Row 1: Full Name, Email, Phone */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label htmlFor="home-contact-name" className="block text-[14px] font-medium text-[#333333]">
                Full Name (required)
              </label>
              <input
                id="home-contact-name"
                type="text"
                required
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                placeholder="Enter your full name"
                className="w-full min-h-[48px] px-4 py-3 rounded-[8px] border border-[#8A8A8A] bg-white text-[16px] text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#47701E] transition"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="home-contact-email" className="block text-[14px] font-medium text-[#333333]">
                Email (required)
              </label>
              <input
                id="home-contact-email"
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="Enter your email address"
                className="w-full min-h-[48px] px-4 py-3 rounded-[8px] border border-[#8A8A8A] bg-white text-[16px] text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#47701E] transition"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="home-contact-phone" className="block text-[14px] font-medium text-[#333333]">
                Phone Number (required)
              </label>
              <input
                id="home-contact-phone"
                type="tel"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="Enter your phone number"
                className="w-full min-h-[48px] px-4 py-3 rounded-[8px] border border-[#8A8A8A] bg-white text-[16px] text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#47701E] transition"
              />
            </div>
          </div>

          {/* Row 2: Address, City, Zip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label htmlFor="home-contact-address" className="block text-[14px] font-medium text-[#333333]">
                Address
              </label>
              <input
                id="home-contact-address"
                type="text"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Enter your address"
                className="w-full min-h-[48px] px-4 py-3 rounded-[8px] border border-[#8A8A8A] bg-white text-[16px] text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#47701E] transition"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="home-contact-city" className="block text-[14px] font-medium text-[#333333]">
                City
              </label>
              <input
                id="home-contact-city"
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                placeholder="Enter your city"
                className="w-full min-h-[48px] px-4 py-3 rounded-[8px] border border-[#8A8A8A] bg-white text-[16px] text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#47701E] transition"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="home-contact-zip" className="block text-[14px] font-medium text-[#333333]">
                Postal Code
              </label>
              <input
                id="home-contact-zip"
                type="text"
                value={formData.zip}
                onChange={(e) => setFormData({ ...formData, zip: e.target.value })}
                placeholder="Enter your postal code"
                className="w-full min-h-[48px] px-4 py-3 rounded-[8px] border border-[#8A8A8A] bg-white text-[16px] text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#47701E] transition"
              />
            </div>
          </div>

          {/* Row 3: Option Dropdown */}
          <div className="space-y-2">
            <label htmlFor="home-contact-service" className="block text-[14px] font-medium text-[#333333]">
              Select Service of Interest
            </label>
            <div className="relative">
              <select
                id="home-contact-service"
                value={formData.serviceOption}
                onChange={(e) => setFormData({ ...formData, serviceOption: e.target.value })}
                className="w-full min-h-[48px] px-4 py-3 rounded-[8px] border border-[#8A8A8A] bg-white text-[16px] text-[#1B1C1C] appearance-none focus:outline-none focus:ring-2 focus:ring-[#47701E] transition pr-10"
              >
                <option value="">Choose an Option</option>
                <option value="residential">Residential Solar Installation (5kVA - 15kVA)</option>
                <option value="commercial">Commercial & Industrial Power Solutions (30kVA+)</option>
                <option value="buy_small">Buy Small Solar Installment Financing</option>
                <option value="street_lighting">Solar Street Lighting & Community Projects</option>
                <option value="audit">Energy Audit, Inverter Repairs & Maintenance</option>
              </select>
              <ChevronDown className="w-5 h-5 text-gray-600 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Row 4: Message Textarea */}
          <div className="space-y-2">
            <label htmlFor="home-contact-message" className="block text-[14px] font-medium text-[#333333]">
              Message (required)
            </label>
            <textarea
              id="home-contact-message"
              rows={4}
              required
              value={formData.message}
              onChange={(e) => setFormData({ ...formData, message: e.target.value })}
              placeholder="Type your message"
              className="w-full px-4 py-3 rounded-[8px] border border-[#8A8A8A] bg-white text-[16px] text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#47701E] transition resize-none"
            />
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-4 rounded-xl text-base font-bold bg-[#47701E] text-white hover:bg-[#3B5E18] transition shadow-xs flex items-center justify-center cursor-pointer min-h-[52px]"
            >
              Send Message
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
