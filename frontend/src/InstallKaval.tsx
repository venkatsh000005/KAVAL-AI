import { useState, useSyncExternalStore } from 'react';

type InstallEvent = Event & {
    prompt: () => Promise<unknown>;
};

let installEvent: InstallEvent | null = null;

let installed =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & {
        standalone?: boolean
    }).standalone);

const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
        listeners.delete(fn);
    };
}

function notify() {
    listeners.forEach(fn => fn());
}

function snapshot() {
    return installed
        ? 'installed'
        : installEvent
        ? 'ready'
        : 'manual';
}

if (window.isSecureContext && !installed) {

    window.addEventListener('beforeinstallprompt', event => {
        if (!('prompt' in event)) return;
        event.preventDefault();
        installEvent = event as InstallEvent;
        notify();
    });

    window.addEventListener('appinstalled', () => {
        installed = true;
        installEvent = null;
        notify();
    });
}

export function InstallKaval({ tamil }: { tamil: boolean }) {

    const mode = useSyncExternalStore(subscribe, snapshot);
    const [help, setHelp] = useState(false);

    if (mode === 'installed') return null;

    async function install() {
        if (!installEvent) {
            setHelp(!help);
            return;
        }

        const event = installEvent;

        installEvent = null;
        notify();

        try {
            await event.prompt();
        } catch {
            setHelp(true);
        }
    }

    return (
        <div style={{
            marginTop: 15,
            color: '#650123',
            fontSize: 13,
            lineHeight: 1.6
        }}>

            <button
                type="button"
                onClick={install}
                style={{
                    width: '100%',
                    minHeight: 45,
                    padding: 10,
                    borderRadius: 10,
                    border: '1px solid #BD9952',
                    background: '#FFF9EE',
                    color: '#650123',
                    fontWeight: 600,
                    cursor: 'pointer'
                }}
            >
                {mode === 'ready'
                    ? (tamil
                        ? 'KAVAL AI நிறுவவும்'
                        : 'Install KAVAL AI')
                    : (tamil
                        ? 'நிறுவும் வழிமுறை'
                        : 'How to install KAVAL AI')}
            </button>

            {help && (
                <div role="status" style={{
                    padding: 14,
                    marginTop: 10,
                    borderRadius: 10,
                    background: '#FAF3F5',
                    border: '1px solid #E8D8DE'
                }}>

                    {!window.isSecureContext ? (
                        tamil
                        ? 'பாதுகாப்பான HTTPS முகவரி தேவை.'
                        : 'Open the application using a trusted HTTPS address.'
                    ) : tamil ? (
                        <>
                            Android Chrome மெனுவில் Install app
                            என்பதைத் தேர்ந்தெடுக்கவும்.
                            <br/><br/>
                            iPhone Safari இல் Share மற்றும்
                            Add to Home Screen தேர்ந்தெடுக்கவும்.
                        </>
                    ) : (
                        <>
                            <strong>Android</strong>
                            <br/>
                            Chrome menu → Install app or
                            Add to Home screen.
                            <br/><br/>

                            <strong>iPhone</strong>
                            <br/>
                            Safari → Share → Add to Home Screen.
                            <br/><br/>

                            <strong>Desktop</strong>
                            <br/>
                            Check your browser menu for Install app.
                        </>
                    )}

                </div>
            )}
        </div>
    );
}