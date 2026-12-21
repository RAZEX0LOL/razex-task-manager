import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PRIORITY_LABELS } from "../utils";

const COLORS = { high: "#e07882", medium: "#d5a249", normal: "#7195a7", low: "#68a897" };

export const Chart = ({ data }) => {
  const hasData = data?.some((item) => Number(item.total) > 0);

  if (!hasData) {
    return (
      <p className='py-10 text-sm text-content-muted'>Данных пока нет</p>
    );
  }

  return (
    <div className='h-48 w-full' role='img' aria-label={(data || []).map((item) => `${PRIORITY_LABELS[item.name?.toLowerCase()] || item.name}: ${item.total}`).join(", ")}>
      <ResponsiveContainer width='100%' height='100%'>
        <BarChart data={data} layout='vertical' margin={{ left: 0, right: 24 }} barSize={12}>
          <XAxis
            axisLine={false}
            type='number'
            allowDecimals={false}
            tickLine={false}
            tick={{ fill: "rgb(var(--color-content-muted))", fontSize: 12 }}
          />
          <YAxis
            type='category'
            dataKey='name'
            width={78}
            tickFormatter={(value) => PRIORITY_LABELS[value?.toLowerCase()] || value}
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "rgb(var(--color-content-muted))", fontSize: 12 }}
          />
          <Tooltip
            labelFormatter={(value) => PRIORITY_LABELS[value?.toLowerCase()] || value}
            formatter={(value) => [value, "Задач"]}
            cursor={{ fill: "rgb(var(--color-surface-muted))" }}
            contentStyle={{
              background: "rgb(var(--color-surface))",
              border: "1px solid rgb(var(--color-line))",
              borderRadius: 8,
              color: "rgb(var(--color-content))",
            }}
          />
          <CartesianGrid horizontal={false} stroke='rgb(var(--color-line))' strokeDasharray='3 3' />
          <Bar dataKey='total' radius={[0, 3, 3, 0]}>
            {data?.map((item) => <Cell key={item.name} fill={COLORS[item.name?.toLowerCase()] || COLORS.normal} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
