import test from 'node:test';
import assert from 'node:assert/strict';
import { mapOverviewSections } from '../src/services/dashboardOverview.js';
test('only authorized sections are exposed; zero counts and empty lists are valid', () => {
    const sections = mapOverviewSections({sections: {
        patients: {status:'success', data:{total:0}},
        audit: {status:'success', data:[]},
        lab: {status:'success', data:{total:99}}
    }}, [{key:'patients'}, {key:'audit'}], 'now');
    assert.deepEqual(Object.keys(sections), ['patients','audit']);
    assert.equal(sections.patients.data.total, 0);
    assert.deepEqual(sections.audit.data, []);
});
test('missing and failed sections fail independently', () => {
    const sections = mapOverviewSections({sections:{beds:{status:'error'}}}, [{key:'beds'}, {key:'patients'}]);
    assert.equal(sections.beds.status,'error');
    assert.equal(sections.patients.data,null);
});
test('invalid envelope rejected', () => {
    for (const value of [null, {}, {sections:[]}]) assert.throws(() => mapOverviewSections(value, []));
});
