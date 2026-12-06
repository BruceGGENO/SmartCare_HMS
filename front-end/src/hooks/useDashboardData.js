
import {
    useState,
    useEffect,
    useCallback,
    useMemo,
} from 'react';

import { useAuth } from '../services/AuthContext';


import { getAuthorizedSources } from '../services/dashboard.service';
import { DASHBOARD_SOURCES } from '../config/dashboard.config';
import { getSessionGeneration } from '../services/session';
import { dashboardSessionKey } from '../services/dashboardSession';
import api from '../services/api';
import { mapOverviewSections } from '../services/dashboardOverview';
import { getApiErrorMessage, isRequestCancelled } from '../utils/apiError';

export default function useDashboardData() {
    const { user, token } = useAuth();

    const [results, setResults] = useState({});
    const [refreshVersion, setRefreshVersion] =
        useState(0);

    const authenticated = Boolean(token && user);
    const generation = getSessionGeneration();
    const sourceKeys = JSON.stringify(authenticated
        ? getAuthorizedSources(user).map(source => source.key)
        : []);
    const sources = useMemo(() => {
        const keys = new Set(JSON.parse(sourceKeys));
        return DASHBOARD_SOURCES.filter(source => keys.has(source.key));
    }, [sourceKeys]);
    const sessionKey = dashboardSessionKey(generation, authenticated, sources.map(source => source.key));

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
            if (!active || generation !== getSessionGeneration()) return;
            setResults(previous => previous.sessionKey === sessionKey && previous.refreshVersion === refreshVersion
                ? { ...previous, sections } : previous);
        }

        if (authenticated && sources.length) void loadOverview();

        return () => {
            active = false;
            controller.abort();
        };
    }, [
        sources,
        sessionKey,
        refreshVersion,
        authenticated,
        generation,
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
