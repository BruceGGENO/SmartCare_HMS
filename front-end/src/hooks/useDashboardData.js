
import {
    useState,
    useEffect,
    useCallback,
    useMemo,
} from 'react';

import { useAuth } from '../services/AuthContext';


import {
    getAuthorizedSources,
    fetchDashboardSource,
    summarizePatients,
    summarizeAppointments,
    summarizeBilling,
    summarizeRevenue,
    summarizeAudit,
    summarizeBeds,
    summarizeLab,
    summarizePharmacy,
    summarizeWaiting,
    summarizeForecast,
} from '../services/dashboard.service';


import {
    getApiErrorMessage,
    isRequestCancelled,
} from '../utils/apiError';


const TRANSFORMERS = {
    patients: summarizePatients,
    appointments: summarizeAppointments,
    beds: summarizeBeds,
    billing: summarizeBilling,
    revenue: summarizeRevenue,
    lab: summarizeLab,
    pharmacy: summarizePharmacy,
    waiting: summarizeWaiting,
    forecast: summarizeForecast,
    audit: summarizeAudit,
};


export default function useDashboardData() {
    const { user, token } = useAuth();

    const [results, setResults] = useState({});
    const [refreshVersion, setRefreshVersion] =
        useState(0);

    const sources = useMemo(
        () => getAuthorizedSources(user),
        [user]
    );

    const sessionKey = useMemo(
        () => ({
            token,
            userId: user?.userId,
            sources,
        }),
        [token, user?.userId, sources]
    );

    const refresh = useCallback(() => {
        setRefreshVersion(previous => previous + 1);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        let active = true;

        const initialResults = {};

        for (const source of sources) {
            initialResults[source.key] = {
                status: 'loading',
                data: null,
                error: null,
                updatedAt: null,
            };
        }

        setResults({
            sessionKey,
            refreshVersion,
            sections: initialResults,
        });

        async function loadSource(source) {
            try {
                const response =
                    await fetchDashboardSource(
                        source,
                        controller.signal
                    );

                const transform =
                    TRANSFORMERS[source.key];

                const data = transform
                    ? transform(response)
                    : response;

                if (!active) return;

                setResults(previous => {
                    if (
                        previous.sessionKey !== sessionKey ||
                        previous.refreshVersion !==
                        refreshVersion
                    ) {
                        return previous;
                    }

                    return {
                        ...previous,
                        sections: {
                            ...previous.sections,
                            [source.key]: {
                                status: 'success',
                                data,
                                error: null,
                                updatedAt:
                                    new Date().toISOString(),
                            },
                        },
                    };
                });
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return;
                }

                setResults(previous => {
                    if (
                        previous.sessionKey !== sessionKey ||
                        previous.refreshVersion !==
                        refreshVersion
                    ) {
                        return previous;
                    }

                    return {
                        ...previous,
                        sections: {
                            ...previous.sections,
                            [source.key]: {
                                status: 'error',
                                data: null,
                                error: getApiErrorMessage(
                                    error,
                                    'Unable to load this section.'
                                ),
                                updatedAt: null,
                            },
                        },
                    };
                });
            }
        }

        if (token && user) {
            sources.forEach(source => {
                void loadSource(source);
            });
        }

        return () => {
            active = false;
            controller.abort();
        };
    }, [
        sources,
        sessionKey,
        refreshVersion,
        token,
        user,
    ]);

    const currentResults =
        results.sessionKey === sessionKey &&
            results.refreshVersion === refreshVersion
            ? results.sections
            : {};

    const sections = Object.fromEntries(
        sources.map(source => [
            source.key,
            currentResults[source.key] || {
                status: 'loading',
                data: null,
                error: null,
                updatedAt: null,
            },
        ])
    );

    const entries = Object.values(sections);

    return {
        sections,
        refresh,
        isLoading: entries.some(
            section => section.status === 'loading'
        ),
        hasErrors: entries.some(
            section => section.status === 'error'
        ),
        hasData: entries.some(
            section => section.status === 'success'
        ),
        authorizedSources: sources,
    };
}
