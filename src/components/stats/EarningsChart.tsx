import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import { formatCompact, formatMoney, formatNumber } from '@/lib/format';
import type { ChartPoint } from '@/types';

const ChartTooltip = ({ active, payload }: TooltipProps<number, string>) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as ChartPoint;
  return (
    <div className="rounded-xl border border-line bg-bg/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <p className="font-semibold text-muted">{p.label}</p>
      <p className="mt-1 font-num text-sm font-extrabold text-white">{formatMoney(p.earned)}</p>
      <p className="mt-0.5 text-muted">
        {formatNumber(p.conversions)} конв. · {formatNumber(p.clicks)} переходов
      </p>
    </div>
  );
};

export const EarningsChart = ({ data, height = 200 }: { data: ChartPoint[]; height?: number }) => (
  <div style={{ height }} className="-mx-1">
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="earnFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#00F0FF" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#00F0FF" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
        <XAxis
          dataKey="label"
          tick={{ fill: '#8A94A8', fontSize: 10 }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          minTickGap={24}
        />
        <YAxis
          tick={{ fill: '#8A94A8', fontSize: 10 }}
          tickLine={false}
          axisLine={false}
          width={38}
          tickFormatter={(v: number) => formatCompact(v)}
        />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'rgba(0,240,255,0.4)', strokeDasharray: '3 3' }} />
        <Area
          type="monotone"
          dataKey="earned"
          stroke="#00F0FF"
          strokeWidth={2}
          fill="url(#earnFill)"
          activeDot={{ r: 5, stroke: '#0A0D14', strokeWidth: 2, fill: '#00F0FF' }}
          animationDuration={600}
        />
      </AreaChart>
    </ResponsiveContainer>
  </div>
);
