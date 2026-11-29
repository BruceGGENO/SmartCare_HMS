
import { useEffect, useState } from 'react';
import axios from 'axios';
import { API_CONFIG } from '../config/api.config';

export default function useApiHealth() {
    const [status, setStatus] = useState('checking');

    useEffect(() => {
        let active = true;
        let timer;
        const controller = new AbortController();

        const checkHealth = async () => {
            try {
                const response = await axios.get(
                    `${API_CONFIG.baseURL}/health`,
                    {
                        timeout: API_CONFIG.healthTimeout,
                        signal: controller.signal,
                    }
                );

                if (active) {
                    setStatus(
                        response.data?.status === 'Healthy'
                            ? 'connected'
                            : 'disconnected'
                    );
                }
            } catch {
                if (active) {
                    setStatus('disconnected');
                }
            } finally {
                if (active) {
                    timer = setTimeout(
                        checkHealth,
                        API_CONFIG.healthCheckInterval
                    );
                }
            }
        };

        checkHealth();

        return () => {
            active = false;
            clearTimeout(timer);
            controller.abort();
        };
    }, []);

    return status;
}
