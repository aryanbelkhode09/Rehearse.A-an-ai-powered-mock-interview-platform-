import { CinematicHeroIntro } from "@/components/landing/CinematicHeroIntro";
import { FeatureSpotlightGrid } from "@/components/landing/FeatureSpotlightGrid";

export default function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip scroll-smooth text-white">
      {/* Pinned full-screen video + scrolling Hero overlay, followed by Features gliding over the video */}
      <main className="relative">
        <CinematicHeroIntro />

        {/* Scroll Layer 2: Frosted Feature Grid glides smoothly up OVER the stuck video */}
        <section
          id="features"
          className="relative z-20 mx-auto max-w-6xl px-6 pb-24 pt-12"
        >
          <FeatureSpotlightGrid />
        </section>
      </main>

      <footer className="relative z-20 border-t border-white/15 bg-slate-950/45 py-6 text-center text-xs text-slate-300 backdrop-blur-md">
        © {new Date().getFullYear()} Rehearse.A! — AI Voice Mock Interview Agent for Students.
      </footer>
    </div>
  );
}
