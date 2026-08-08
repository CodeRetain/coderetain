import { useEffect, useRef } from "react";
import { store, useStore } from "./state/store";
import { useKeyboard } from "./hooks/useKeyboard";
import { st, MONO } from "./lib/style";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { HelpModal } from "./components/HelpModal";
import { SettingsPanel } from "./components/SettingsPanel";
import { PrivacyView } from "./components/PrivacyView";
import { TopicsView } from "./components/TopicsView";
import { EmailPrompt } from "./components/EmailPrompt";
import { HomeView } from "./components/home/HomeView";
import { TrackView } from "./components/home/TrackView";
import { LessonView } from "./components/lesson/LessonView";
import { ChallengeView } from "./components/challenge/ChallengeView";
import { NotFoundView } from "./components/NotFoundView";
import { SkillMapDrawer } from "./components/map/SkillMapDrawer";

export default function App() {
  const s = useStore();
  useKeyboard();

  useEffect(() => {
    store.init();
  }, []);

  // reset scroll when the view changes — including lesson→lesson and
  // track→track moves via back/forward, where s.view alone doesn't budge
  const content = useRef<HTMLElement>(null);
  const loc = `${s.view}:${s.conceptId ?? ""}:${s.trackId ?? ""}`;
  const lastLoc = useRef(loc);
  useEffect(() => {
    if (lastLoc.current === loc) return;
    lastLoc.current = loc;
    if (!content.current) return;
    content.current.scrollTop = 0;
    // The link that navigated has just unmounted, so focus fell to <body> and
    // the next Tab would restart from the top of the page. Hand it to the main
    // landmark instead — unless the new view already claimed focus (the lesson
    // autofocuses its start button), which is why this checks first.
    if (document.activeElement === document.body) {
      content.current.focus({ preventScroll: true });
    }
  }, [loc]);

  const ready = s.ready;

  return (
    // 100dvh, not 100vh: on mobile Safari/Chrome the URL bar makes 100vh taller
    // than the visible area, which pushes the footer off screen.
    <div
      style={st(
        `height:100dvh;display:flex;flex-direction:column;overflow:hidden;background:var(--bg);color:var(--body);font-family:var(--font-body);font-size:14px`,
      )}
    >
      <a href="#main" className="skipLink">
        Skip to content
      </a>
      <Header />
      <div style={st("flex:1;min-height:0;position:relative;display:flex")}>
        <main
          id="main"
          tabIndex={-1}
          ref={content}
          style={st("flex:1;min-width:0;overflow-y:auto;overflow-x:hidden;outline:none")}
        >
          {!ready && (
            <div
              style={st(
                `padding:80px 32px;text-align:center;font-family:${MONO};font-size:12px;color:var(--muted)`,
              )}
            >
              loading concepts…
            </div>
          )}
          {ready && s.view === "home" && <HomeView />}
          {ready && s.view === "track" && <TrackView />}
          {ready && s.view === "topics" && <TopicsView />}
          {ready && s.view === "lesson" && <LessonView />}
          {ready && s.view === "challenge" && <ChallengeView />}
          {ready && s.view === "privacy" && <PrivacyView />}
          {ready && s.view === "notFound" && <NotFoundView />}
        </main>
        {ready && s.mapOpen && <SkillMapDrawer />}
        {ready && s.settingsOpen && <SettingsPanel />}
      </div>
      {ready && s.emailPromptOpen && <EmailPrompt />}
      <Footer />
      {s.helpOpen && <HelpModal />}
    </div>
  );
}
