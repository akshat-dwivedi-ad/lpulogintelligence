import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";

const COLORS = ["#2563eb", "#0f766e", "#d97706", "#7c3aed", "#0891b2", "#64748b", "#dc2626"];
const PRIORITY_COLORS = { LOW: "#64748b", MEDIUM: "#d97706", HIGH: "#dc2626" };

function ChartEmpty() {
  return <div className="flex h-56 items-center justify-center rounded-lg bg-slate-50 text-sm text-slate-500">No data available for this selection.</div>;
}

export function BarSummaryChart({ data, dataKey = "count", nameKey = "name", horizontal = false }) {
  if (!data?.length) return <ChartEmpty />;
  const Chart = horizontal ? BarChart : BarChart;
  return <div className="h-56 w-full"><ResponsiveContainer>
    <Chart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 12, bottom: 8, left: horizontal ? 14 : 0 }}>
      <CartesianGrid stroke="#e8edf4" vertical={false} />
      {horizontal ? <><XAxis type="number" hide /><YAxis dataKey={nameKey} type="category" width={110} tick={{ fontSize: 11 }} /></> : <><XAxis dataKey={nameKey} tick={{ fontSize: 11 }} interval={0} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} /></>}
      <Tooltip />
      <Bar dataKey={dataKey} fill="#2563eb" radius={[4, 4, 0, 0]}>{horizontal && data.map((item, index) => <Cell key={item[nameKey]} fill={COLORS[index % COLORS.length]} />)}</Bar>
    </Chart>
  </ResponsiveContainer></div>;
}

export function TrendChart({ data }) {
  if (!data?.length) return <ChartEmpty />;
  return <div className="h-56 w-full"><ResponsiveContainer><AreaChart data={data} margin={{ top: 8, right: 12, bottom: 8, left: -18 }}>
    <defs><linearGradient id="logTrend" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563eb" stopOpacity={0.18} /><stop offset="95%" stopColor="#2563eb" stopOpacity={0} /></linearGradient></defs>
    <CartesianGrid stroke="#e8edf4" vertical={false} /><XAxis dataKey="date" tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} /><Tooltip />
    <Area type="monotone" dataKey="count" stroke="#2563eb" strokeWidth={2} fill="url(#logTrend)" />
  </AreaChart></ResponsiveContainer></div>;
}

export function DistributionChart({ data, priority = false }) {
  if (!data?.some((item) => item.count > 0)) return <ChartEmpty />;
  const entries = data.filter((item) => item.count > 0);
  return <div className="h-56 w-full"><ResponsiveContainer><PieChart>
    <Pie data={entries} dataKey="count" nameKey="name" innerRadius={52} outerRadius={82} paddingAngle={3}>
      {entries.map((item, index) => <Cell key={item.name} fill={priority ? PRIORITY_COLORS[item.name] : COLORS[index % COLORS.length]} />)}
    </Pie><Tooltip />
  </PieChart></ResponsiveContainer></div>;
}

export function ClusterScatter({ data }) {
  if (!data?.length) return <ChartEmpty />;
  const labels = [...new Set(data.map((item) => item.cluster_label))];
  return <div className="h-80 w-full"><ResponsiveContainer><ScatterChart margin={{ top: 12, right: 18, bottom: 18, left: 0 }}>
    <CartesianGrid stroke="#e8edf4" /><XAxis type="number" dataKey="visualization_x" name="Component 1" tick={{ fontSize: 11 }} /><YAxis type="number" dataKey="visualization_y" name="Component 2" tick={{ fontSize: 11 }} /><ZAxis range={[50, 50]} />
    <Tooltip cursor={{ strokeDasharray: "3 3" }} />
    {labels.map((label, index) => <Scatter key={label} name={label === -1 ? "Noise (-1)" : `Cluster ${label}`} data={data.filter((item) => item.cluster_label === label)} fill={label === -1 ? "#94a3b8" : COLORS[index % COLORS.length]} />)}
  </ScatterChart></ResponsiveContainer></div>;
}

export { COLORS, PRIORITY_COLORS };
