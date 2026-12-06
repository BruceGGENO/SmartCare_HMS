
import {
    useState,
    useEffect,
    useCallback,
    useMemo,
} from 'react';

import { useAuth } from '../services/AuthContext';


import { getAuthorizedSources } from '../services/dashboard.service';
import api from '../services/api';
import { mapOverviewSections } from '../services/dashboardOverview';
import { getApiErrorMessage, isRequestCancelled } from '../utils/apiError';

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

        async function loadOverview() {
            let sections;
            try {
                const { data } = await api.get('/dashboard/overview', {
                    signal: controller.signal,
                    skipCache: true,
                });
                sections = mapOverviewSections(data, sources);
            } catch (error) {
                if (!active || controller.signal.aborted || isRequestCancelled(error)) return;
                sections = Object.fromEntries(sources.map(({ key }) => [key, {
                    status: 'error', data: null, updatedAt: null,
                    error: getApiErrorMessage(error, 'Unable to load this section.'),
                }]));
            }
            if (!active) return;
            setResults(previous => previous.sessionKey === sessionKey && previous.refreshVersion === refreshVersion
                ? { ...previous, sections } : previous);
        }

        if (token && user && sources.length) void loadOverview();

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
