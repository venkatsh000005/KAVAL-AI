import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { CommandPalette } from './CommandPalette';
import { RouteFallback } from '../ui/States';
import { useI18n } from '../i18n/I18nContext';

const VoiceAssistantPanel = lazy(() => import('../features/voice/VoiceAssistantPanel'));

/**
 * Application shell.
 *
 * Owns the chrome that persists across all 30 workspaces: the navigation rail,
 * the top bar, the command palette and the voice assistant panel. Page content
 * arrives through <Outlet /> so each workspace scrolls independently and the
 * shell never remounts on navigation.
 */


import {Modal} from '../ui/Modal';
import {useToast} from '../ui/Toast';

const Assistant=lazy(()=>import('../pages/AdvancedPages').then(m=>({
 default:m.CopilotPage
})));

function FloatingAssistant(){
 const [open,setOpen]=useState(false);
 const {t}=useI18n(), {notify}=useToast();
 const close=useCallback(()=>setOpen(false),[]);

 return <>
  <button
   aria-label={t('nav.aiCopilot')}
   title={t('nav.aiCopilot')}
   className="fixed bottom-4 right-4 z-30 grid size-12 place-items-center rounded-full border border-gold bg-sidebar shadow-lg hover:scale-105"
   onClick={()=>setOpen(true)}>
   <img src="/brand/kaval-icon.png" alt="" className="size-10"/>
  </button>

  <Modal
   open={open}
   onClose={close}
   title={t('nav.aiCopilot')}
   size="lg">
   <Suspense fallback={<RouteFallback/>}>
    <Assistant notify={notify}/>
   </Suspense>
  </Modal>
 </>;
}

const COLLAPSED_KEY = 'kaval.sidebar.collapsed';

export const AppShell: React.FC = () => {
  const { t } = useI18n();
  const location = useLocation();

  // KAVAL_RIGHT_PANEL
  React.useLayoutEffect(() => {
    if (location.hash) return;

    const panel = document.getElementById('kaval-main');

    if (panel) panel.scrollTop = 0;

  }, [location.key, location.hash]);


  


  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((current) => {
      try {
        window.localStorage.setItem(COLLAPSED_KEY, String(!current));
      } catch {
        // Non-fatal.
      }
      return !current;
    });
  }, []);

  /* Close the mobile drawer whenever the route changes. */
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  /* Ctrl/Cmd+K opens the palette from anywhere; Escape closes the overlays. */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openVoice = useCallback(() => setVoiceOpen(true), []);
  const closeVoice = useCallback(() => setVoiceOpen(false), []);

  return (
    <div className="kaval-wine flex h-dvh overflow-hidden bg-page text-ink">
      <a
        href="#kaval-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-100 focus:rounded-sm focus:border focus:border-gold focus:bg-surface focus:px-3 focus:py-2 focus:text-[12px] focus:font-semibold focus:text-ink"
      >
        {t('a11y.skipToContent')}
      </a>

      <Sidebar
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Topbar
          onOpenSearch={() => setPaletteOpen(true)}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenVoice={openVoice}
        />

        <main
          id="kaval-main"
          aria-label={t('a11y.mainRegion')}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-20! px-3 py-4 lg:px-5 lg:py-5"
        >
          <div key={location.pathname} className="animate-[fadeRise_200ms_var(--ease-out)]">
            <Suspense fallback={<RouteFallback />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      
 {location.pathname!=='/copilot' &&
 !voiceOpen && !mobileOpen && !paletteOpen &&
 <FloatingAssistant key={location.pathname}/>}
 <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onOpenVoice={openVoice} />

      {voiceOpen && (
        <Suspense fallback={null}>
          <VoiceAssistantPanel open={voiceOpen} onClose={closeVoice} />
        </Suspense>
      )}
    </div>
  );
};
