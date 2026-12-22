import React from 'react';
import { BarChart, DonutChart, LineChart } from '../../components/SVGCharts';
import PaginatedTable from '../../components/PaginatedTable';
import { getFormattedSeconds, SUPER_ADMIN_USER_GROWTH, DEVICE_SHARE } from './superAdminHelpers';

const StatSummaryCard = ({ label, value, trend }) => (
  <div className="stat-card">
    <span className="stat-label">{label}</span>
    <span className="stat-value">{value}</span>
    <span className="stat-trend-positive">{trend}</span>
  </div>
);

const RECENT_STATIC_ACTIVITY = [
  { id: 'act-1', text: 'Admin John uploaded 5 videos', time: '5m ago' },
  { id: 'act-2', text: 'User Rahul subscribed', time: '12m ago' },
  { id: 'act-3', text: 'Admin Sarah approved a video', time: '30m ago' },
  { id: 'act-4', text: 'Payment received ₹999', time: '1h ago' },
  { id: 'act-5', text: 'User completed React Course', time: '2h ago' }
];

const computeOverviewRow1Stats = (stats, users, videos, t) => [
  {
    key: 'active',
    label: t('admin.statActiveLearners', 'Active Learners'),
    value: stats?.active_lerners ?? stats?.active_learners ?? 0,
    trend: stats?.active_leraners_percenatge !== undefined ? `+${stats.active_leraners_percenatge}% today` : ''
  },
  {
    key: 'users',
    label: t('admin.statTotalUsers', 'Total Users'),
    value: stats?.total_users ?? stats?.cards?.totalUsers ?? users.length ?? 0,
    trend: stats?.users_growth_percent ? `↑ ${stats.users_growth_percent}% this month` : ''
  },
  {
    key: 'videos',
    label: t('admin.dashboard.totalVideosUploaded', 'Total Videos Uploaded'),
    value: stats?.total_videos ?? stats?.cards?.totalVideos ?? videos.length ?? 0,
    trend: stats?.upload_change !== undefined ? `+${stats.upload_change} today` : ''
  },
  {
    key: 'views',
    label: t('admin.statTotalViews', 'Total Views'),
    value: stats?.total_video_views ?? 0,
    trend: stats?.video_views_growth_percent ? `↑ ${stats.video_views_growth_percent}% weekly` : ''
  }
];

const computeOverviewRow2Stats = (stats, t) => {
  let todayUploadTrend = '';
  if (stats?.upload_change !== undefined) {
    const sign = stats.upload_change >= 0 ? '+' : '';
    todayUploadTrend = `${sign}${stats.upload_change} vs yesterday`;
  }
  return [
    {
      key: 'daily-watch',
      label: t('admin.dashboard.dailyWatchTime', 'Daily Watch Time'),
      value: stats?.today_watch_sec !== undefined ? getFormattedSeconds(stats.today_watch_sec) : '0 min',
      trend: stats?.daily_watch_growth_percent ? `↑ ${stats.daily_watch_growth_percent}% vs yesterday` : ''
    },
    {
      key: 'monthly-watch',
      label: t('admin.dashboard.monthlyWatchTime', 'Monthly Watch Time'),
      value: stats?.month_watch_sec !== undefined ? getFormattedSeconds(stats.month_watch_sec) : '0 min',
      trend: stats?.monthly_target_percent ? `${stats.monthly_target_percent}% of monthly target` : ''
    },
    {
      key: 'courses',
      label: t('admin.statTotalCourses', 'Total Courses'),
      value: stats?.total_courses ?? stats?.totalCourses ?? stats?.cards?.totalCourses ?? 0,
      trend: '🟢 Active catalog'
    },
    {
      key: 'today-uploads',
      label: t('admin.statVideosUploadedToday', 'Videos Uploaded Today'),
      value: stats?.today_uploads ?? 0,
      trend: todayUploadTrend
    }
  ];
};

const OverviewStatsCards = ({ stats, users, videos, t }) => {
  const row1 = computeOverviewRow1Stats(stats, users, videos, t);
  const row2 = computeOverviewRow2Stats(stats, t);

  return (
    <div className="flex-col gap-xl">
      <div className="dashboard-stats-grid">
        {row1.map((card) => <StatSummaryCard key={card.key} label={card.label} value={card.value} trend={card.trend} />)}
      </div>
      <div className="dashboard-stats-grid">
        {row2.map((card) => <StatSummaryCard key={card.key} label={card.label} value={card.value} trend={card.trend} />)}
      </div>
    </div>
  );
};

const OverviewAudienceSidebar = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '32px', minWidth: 0 }}>
    <div className="glass-card" style={{ background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.1) 0%, rgba(229, 9, 20, 0.05) 100%)', border: '1px solid var(--accent-secondary)' }}>
      <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px' }}>🤖 AI Insights</h3>
      <ul style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px', paddingLeft: '16px', margin: 0, lineHeight: '1.4' }}>
        <li>Most Growing Category: <strong style={{ color: 'var(--accent-secondary)' }}>Science & Tech</strong></li>
        <li>Best Performing Admin: <strong style={{ color: '#10b981' }}>Admin A</strong></li>
        <li>Users Likely to Churn: <strong style={{ color: 'var(--accent-primary)' }}>14 users</strong> at risk</li>
        <li>Best Upload Time: <strong style={{ color: 'var(--accent-secondary)' }}>7 PM - 9 PM</strong></li>
        <li>Revenue Forecast: <strong style={{ color: '#10b981' }}>+12% next month</strong></li>
      </ul>
    </div>

    <div className="glass-card">
      <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '16px' }}>Device Analytics</h3>
      <DonutChart data={DEVICE_SHARE} />
    </div>

    <div className="glass-card">
      <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px' }}>Audience Analytics</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '10px' }}>
        <div>
          <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>Users by Country</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px', fontSize: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>India</span><span>65%</span></div>
            <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.04)', borderRadius: '2px' }}><div style={{ width: '65%', height: '100%', background: 'var(--accent-primary)' }} /></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>USA</span><span>18%</span></div>
            <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.04)', borderRadius: '2px' }}><div style={{ width: '18%', height: '100%', background: 'var(--accent-secondary)' }} /></div>
          </div>
        </div>

        <div>
          <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>Users by State</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px', fontSize: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Karnataka</span><span>40%</span></div>
            <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.04)', borderRadius: '2px' }}><div style={{ width: '40%', height: '100%', background: '#10b981' }} /></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Maharashtra</span><span>25%</span></div>
            <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.04)', borderRadius: '2px' }}><div style={{ width: '25%', height: '100%', background: '#3b82f6' }} /></div>
          </div>
        </div>

        <div>
          <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase' }}>Users by City</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px', fontSize: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Bangalore</span><span>35%</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Mumbai</span><span>20%</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>New Delhi</span><span>15%</span></div>
          </div>
        </div>
      </div>
    </div>

    <div className="glass-card">
      <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '16px' }}>Recent Activity</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {RECENT_STATIC_ACTIVITY.map((act) => (
          <div key={act.id} style={{ fontSize: '12px', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '6px' }}>
            <span>{act.text}</span>
            <span style={{ color: 'var(--text-secondary)', fontSize: '10px' }}>{act.time}</span>
          </div>
        ))}
      </div>
    </div>
  </div>
);

const SuperAdminOverviewSection = ({ stats, users, videos, t }) => {
  const dailySignups = stats?.daily_signups ?? 0;
  const weeklySignups = stats?.weekly_signups ?? 0;
  const monthlySignups = stats?.monthly_signups ?? 0;
  const engageMetrics = stats?.engagement_donut_graph?.engagementMetrics;

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <OverviewStatsCards stats={stats} users={users} videos={videos} t={t} />

      <div className="admin-dashboard-layout">
        <div className="flex-col gap-2xl flex-min-zero">
          <div className="dashboard-charts-grid">
            <div className="glass-card">
              <h3 className="card-heading">User Growth Trend</h3>
              <LineChart data={stats?.user_growth || SUPER_ADMIN_USER_GROWTH} />
              <div className="chart-legend-row">
                <span>Daily: {dailySignups}</span>
                <span>•</span>
                <span>Weekly: {weeklySignups}</span>
                <span>•</span>
                <span>Monthly: {monthlySignups}</span>
              </div>
            </div>

            <div className="glass-card">
              <h3 className="card-heading">Active Users Trend</h3>
              <div className="flex-col gap-md" style={{ marginTop: '16px' }}>
                <div className="metric-list-item">
                  <span className="metric-list-label">DAU (Daily Active Users)</span>
                  <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--accent-secondary)' }}>{stats?.dau ?? 0}</span>
                </div>
                <div className="metric-list-item">
                  <span className="metric-list-label">WAU (Weekly Active Users)</span>
                  <span style={{ fontSize: '15px', fontWeight: 700, color: '#3b82f6' }}>{stats?.wau ?? 0}</span>
                </div>
                <div className="metric-list-item">
                  <span className="metric-list-label">MAU (Monthly Active Users)</span>
                  <span style={{ fontSize: '15px', fontWeight: 700, color: '#10b981' }}>{stats?.mau ?? 0}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="glass-card">
            <h3 className="card-heading">Top 10 Videos by Views</h3>
            <BarChart data={stats?.top_videos || []} />
          </div>

          <div className="glass-card">
            <h3 className="card-heading">Trending Content</h3>
            <div className="table-container">
              <PaginatedTable
                headers={['Video', 'Views', 'Watch Time', 'Growth']}
                data={stats?.top_content || []}
                emptyMessage="No trending content found"
                renderRow={(content, idx) => (
                  <tr key={content.id || `${content.title || content.videoLesson || 'content'}-${idx}`}>
                    <td style={{ fontWeight: 600 }}>{content.videoLesson || content.title}</td>
                    <td>{content.views}</td>
                    <td>{content.watchTime}</td>
                    <td style={{ color: '#10b981', fontWeight: 700 }}>{content.completionPercentage}%</td>
                  </tr>
                )}
              />
            </div>
          </div>

          <div className="glass-card">
            <h3 className="card-heading">User Engagement</h3>
            <DonutChart data={stats?.engagement_donut_graph?.engagementShare || []} />
            <div className="grid-auto-fit-cards engage-cards">
              <div className="metric-box">
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Avg Session</span>
                <span style={{ fontSize: '14px', fontWeight: 700 }}>{engageMetrics?.avgSession || '0 min'}</span>
              </div>
              <div className="metric-box">
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Avg Watch Time</span>
                <span style={{ fontSize: '14px', fontWeight: 700 }}>{engageMetrics?.avgWatchTime || '0 min'}</span>
              </div>
              <div className="metric-box">
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Retention Rate</span>
                <span style={{ fontSize: '14px', fontWeight: 700, color: '#10b981' }}>{engageMetrics?.retentionRate || '0%'}</span>
              </div>
              <div className="metric-box">
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Bounce Rate</span>
                <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--accent-primary)' }}>{engageMetrics?.bounceRate || '0%'}</span>
              </div>
            </div>
          </div>
        </div>

        <OverviewAudienceSidebar />
      </div>
    </div>
  );
};

export default SuperAdminOverviewSection;
