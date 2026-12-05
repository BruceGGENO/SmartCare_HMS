
import axios from 'axios';

export function getApiErrorMessage(
    error,
    fallback = 'Something went wrong. Please try again.'
) {
    if (axios.isCancel(error)) {
        return 'The request was cancelled.';
    }

    if (
        error?.code === 'ECONNABORTED' ||
        error?.code === 'ETIMEDOUT'
    ) {
        return 'The request timed out. Please try again.';
    }

    if (axios.isAxiosError(error) && !error.response) {
        return 'Unable to connect to the hospital server. Please check your connection.';
    }

    const status = error?.response?.status;
    const data = error?.response?.data;

    if (status === 401) {
        return 'Authentication is required. Please sign in again.';
    }

    if (status === 403) {
        return 'You do not have permission to perform this action.';
    }

    if (status === 404) {
        return 'The requested resource could not be found.';
    }

    if (status === 429) {
        return 'Too many requests. Please try again later.';
    }

    if (status >= 500) {
        return 'The hospital server encountered an error. Please try again later.';
    }

    if (status === 400 || status === 422) {
        if (data?.errors && typeof data.errors === 'object') {
            const validationErrors = Object.values(data.errors)
                .flat()
                .filter(
                    message => typeof message === 'string'
                );

            if (validationErrors.length > 0) {
                return validationErrors.join(' ');
            }
        }

        if (typeof data?.message === 'string' && data.message.trim()) {
            return data.message.trim();
        }

        return 'Please check the information provided and try again.';
    }

    if (status === 409) {
        if (typeof data?.message === 'string' && data.message.trim()) {
            return data.message.trim();
        }
        if (typeof data?.title === 'string' && data.title.trim()) {
            return data.title.trim();
        }
        return 'The operation conflicts with an existing record or its current status.';
    }

    return fallback;
}

export function isRequestCancelled(error) {
    return axios.isCancel(error);
}
