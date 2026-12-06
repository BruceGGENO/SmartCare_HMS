export function mapOverviewSections(data, sources, updatedAt = new Date().toISOString()) {
    if (!data?.sections || typeof data.sections !== 'object' || Array.isArray(data.sections))
        throw new Error('Invalid dashboard response.');
    return Object.fromEntries(sources.map(({ key }) => {
        const section = Object.hasOwn(data.sections, key) ? data.sections[key] : null;
        return [key, section?.status === 'success' && section.data != null
            ? { status: 'success', data: section.data, error: null, updatedAt }
            : { status: 'error', data: null, error: 'Section unavailable.', updatedAt: null }];
    }));
}
