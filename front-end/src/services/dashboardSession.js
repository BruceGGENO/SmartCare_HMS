// A renewed token is not a new dashboard session. The session generation
// changes on logout, account changes and authorization changes.
export function dashboardSessionKey(generation, authenticated, sourceKeys) {
    return JSON.stringify([generation, authenticated, [...sourceKeys].sort()]);
}
