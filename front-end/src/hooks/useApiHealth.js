
import { useEffect, useState } from 'react';
import axios from 'axios';
import { API_CONFIG } from '../config/api.config';

const IDLE_TIMEOUT_MS = 60000;
const ACTIVITY_EVENTS = [
    'pointerdown',
    'keydown',
    'mousemove',
    'touchstart',
    'scroll',
];

export default function useApiHealth() {
    const [status, setStatus] = useState(() =>
        typeof document !== 'undefined' && document.hidden
            ? 'passive'
            : 'checking'
    );

    useEffect(() => {
        let mounted = true;
        let pollTimer = null;
        let idleTimer = null;
        let controller = null;
        let isPassive = document.hidden;
        let lastActivityAt = Date.now();

        const clearTimers = () => {
            if (pollTimer) {
                clearTimeout(pollTimer);
                pollTimer = null;
            }
            if (idleTimer) {
                clearTimeout(idleTimer);
                idleTimer = null;
            }
        };

        const enterPassive = () => {
            if (isPassive) return;
            isPassive = true;
            if (pollTimer) {
                clearTimeout(pollTimer);
                pollTimer = null;
            }
            controller?.abort();
            if (mounted) {
                setStatus('passive');
            }
        };

        const scheduleIdle = () => {
            if (idleTimer) clearTimeout(idleTimer);
            idleTimer = setTimeout(enterPassive, IDLE_TIMEOUT_MS);
        };

        const checkHealth = async () => {
            if (!mounted || isPassive || document.hidden) {
                enterPassive();
                return;
            }

            controller?.abort();
            controller = new AbortController();

            try {
                const response = await axios.get(
                    `${API_CONFIG.baseURL}/health`,
                    {
                        timeout: API_CONFIG.healthTimeout,
                        signal: controller.signal,
                    }
                );

                if (mounted && !isPassive) {
                    setStatus(
                        response.data?.status === 'Healthy'
                            ? 'connected'
                            : 'disconnected'
                    );
                }
            } catch {
                if (mounted && !isPassive && !controller.signal.aborted) {
                    setStatus('disconnected');
                }
            } finally {
                if (mounted && !isPassive && !document.hidden) {
                    pollTimer = setTimeout(
                        checkHealth,
                        API_CONFIG.healthCheckInterval
                    );
                }
            }
        };

        const wakeUp = () => {
            const now = Date.now();
            // Throttle frequent events like mousemove/scroll while already active
            if (!isPassive && now - lastActivityAt < 1000) {
                return;
            }
            lastActivityAt = now;
            scheduleIdle();

            if (isPassive && !document.hidden) {
                isPassive = false;
                setStatus('checking');
                checkHealth();
            }
        };

        const handleVisibilityChange = () => {
            if (document.hidden) {
                enterPassive();
            } else {
                lastActivityAt = Date.now();
                isPassive = false;
                scheduleIdle();
                setStatus('checking');
                checkHealth();
            }
        };

        ACTIVITY_EVENTS.forEach(event =>
            window.addEventListener(event, wakeUp, { passive: true })
        );
        document.addEventListener('visibilitychange', handleVisibilityChange);

        if (!document.hidden) {
            scheduleIdle();
            checkHealth();
        }

        return () => {
            mounted = false;
            clearTimers();
            controller?.abort();
            ACTIVITY_EVENTS.forEach(event =>
                window.removeEventListener(event, wakeUp)
            );
            document.removeEventListener(
                'visibilitychange',
                handleVisibilityChange
            );
        };
    }, []);

    return status;
}
