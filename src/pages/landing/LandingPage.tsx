import { useEffect } from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { PageTransition } from "@/components/shared/PageTransition";
import { Hero } from "./sections/Hero";
import { LogoStrip } from "./sections/LogoStrip";
import { Features } from "./sections/Features";
import { UseCases } from "./sections/UseCases";
import { Showcase } from "./sections/Showcase";
import { HowItWorks } from "./sections/HowItWorks";
import { Testimonials } from "./sections/Testimonials";
import { Pricing } from "./sections/Pricing";
import { CTA } from "./sections/CTA";

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 26, restDelta: 0.001 });
  return (
    <motion.div
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-[60] h-1 origin-left bg-brand-gradient"
    />
  );
}

export default function LandingPage() {
  useEffect(() => {
    document.title = "Phino AI — AI Voice Agents That Win You Customers";
  }, []);

  return (
    <PageTransition>
      <div className="noise relative min-h-screen">
        <ScrollProgress />
        <Navbar />
        <main>
          <Hero />
          <LogoStrip />
          <UseCases />
          <Features />
          <Showcase />
          <HowItWorks />
          <Testimonials />
          <Pricing />
          <CTA />
        </main>
        <Footer />
      </div>
    </PageTransition>
  );
}
