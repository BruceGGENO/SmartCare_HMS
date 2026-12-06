import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardSessionKey } from '../src/services/dashboardSession.js';
test('token renewal preserves dashboard identity', () => {
    assert.equal(dashboardSessionKey(1,true,['beds','patients']), dashboardSessionKey(1,true,['patients','beds']));
});
test('session generation changes invalidate dashboard identity even with identical permissions', () => {
    assert.notEqual(dashboardSessionKey(1,true,['beds']),dashboardSessionKey(2,true,['beds']));
});
test('logout and permission changes invalidate dashboard identity', () => {
    const key=dashboardSessionKey(1,true,['beds','patients']);
    assert.notEqual(key,dashboardSessionKey(1,false,[]));
    assert.notEqual(key,dashboardSessionKey(1,true,['beds']));
});
