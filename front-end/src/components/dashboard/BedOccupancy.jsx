
import { BedDouble } from 'lucide-react';

import DashboardSection from './DashboardSection';

import {
    formatNumber,
    formatPercentage,
} from '../../utils/formatters';

export default function BedOccupancy({
    section,
    onRetry,
}) {
    const data = section?.data;

    const circumference = 2 * Math.PI * 62;

    const segments = data
        ? [
            {
                label: 'Occupied',
                value: data.occupied,
                color: '#0066cc',
            },
            {
                label: 'Available',
                value: data.available,
                color: '#059669',
            },
            {
                label: 'Other statuses',
                value: data.other,
                color: '#94a3b8',
            },
        ]
        : [];

    let offset = 0;

    return (
        <DashboardSection
            title="Bed occupancy"
            description="Current bed utilization"
            icon={BedDouble}
            status={section?.status || 'loading'}
            error={section?.error}
            onRetry={onRetry}
            empty={data?.total === 0}
            emptyMessage="No bed records are available."
        >
            {data && data.total > 0 && (
                <div className="flex flex-col
                                items-center gap-6
                                sm:flex-row">

                    <svg
                        viewBox="0 0 160 160"
                        className="h-40 w-40 shrink-0"
                        role="img"
                        aria-label={`Bed occupancy:
                            ${formatPercentage(
                            data.occupancyRate
                        )}`}
                    >
                        <circle
                            cx="80"
                            cy="80"
                            r="62"
                            fill="none"
                            stroke="#e2e8f0"
                            strokeWidth="16"
                        />

                        {segments.map(segment => {
                            const length =
                                (segment.value / data.total) *
                                circumference;

                            const currentOffset = offset;

                            offset += length;

                            return (
                                <circle
                                    key={segment.label}
                                    cx="80"
                                    cy="80"
                                    r="62"
                                    fill="none"
                                    stroke={segment.color}
                                    strokeWidth="16"
                                    strokeDasharray={
                                        `${length} ${circumference}`
                                    }
                                    strokeDashoffset={
                                        -currentOffset
                                    }
                                    transform="rotate(-90 80 80)"
                                />
                            );
                        })}

                        <text
                            x="80"
                            y="80"
                            textAnchor="middle"
                            className="fill-slate-900
                                       text-2xl font-bold"
                        >
                            {formatPercentage(
                                data.occupancyRate
                            )}
                        </text>

                        <text
                            x="80"
                            y="99"
                            textAnchor="middle"
                            className="fill-slate-500 text-xs"
                        >
                            Occupancy
                        </text>
                    </svg>

                    <div className="w-full flex-1 space-y-4">
                        {segments.map(segment => (
                            <div
                                key={segment.label}
                                className="flex items-center
                                           gap-3"
                            >
                                <span
                                    className="h-3 w-3
                                               rounded-full"
                                    style={{
                                        backgroundColor:
                                            segment.color,
                                    }}
                                />

                                <span className="flex-1
                                                 text-sm
                                                 text-slate-600">
                                    {segment.label}
                                </span>

                                <span className="font-bold
                                                 text-slate-900">
                                    {formatNumber(
                                        segment.value
                                    )}
                                </span>
                            </div>
                        ))}

                        <div className="flex justify-between
                                        border-t
                                        border-slate-100 pt-4">
                            <span className="text-sm
                                             text-slate-500">
                                Total beds
                            </span>

                            <span className="font-bold
                                             text-slate-900">
                                {formatNumber(data.total)}
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </DashboardSection>
    );
}
