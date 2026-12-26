import { Navbar } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { RolesSection } from "@/components/landing/RolesSection";
import { BenefitsSection } from "@/components/landing/BenefitsSection";
import { AboutSection } from "@/components/landing/AboutSection";
import { ContactEnquirySection } from "@/components/landing/ContactEnquirySection";
import { Footer } from "@/components/landing/Footer";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-[#101D32]">
      <Navbar />
      <main>
        <Hero />
        <FeaturesSection />
        <HowItWorks />
        <RolesSection />
        <BenefitsSection />
        <AboutSection />
        <ContactEnquirySection />
      </main>
      <Footer />
    </div>
  );
}
