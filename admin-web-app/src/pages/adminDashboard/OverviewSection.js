import React from 'react';
import { LineChart } from '../../components/SVGCharts';
import PaginatedTable from '../../components/PaginatedTable';
import { formatMetricValue } from '../../utils/metricFormatter';
import { getFormattedSeconds } from './adminHelpers';

const formatGrowthBadge = (rawPercent, fallbackText, periodSuffix) => {
  if (!rawPercent) return fallbackText;
  const numeric = Number.parseFloat(rawPercent);
  const arrow = numeric >= 0 ? '↑' : '↓';
  return `${arrow} ${Math.abs(numeric)}% ${periodSuffix}`;
};

const isNonNegativeGrowth = (rawPercent) => Number.parseFloat(rawPercent || 0) >= 0;

const computeWatchMinutesFallback = (watchTimePerVideo, multiplier = 1) => {
  if (!Array.isArray(watchTimePerVideo)) return '--';
  const totalMinutes = watchTimePerVideo.reduce((sum, item) => sum + item.minutes, 0) * multiplier;
  return `${totalMinutes} min`;
};

const buildFunnelLevels = (stats, users) => {
  const rawRegistered = stats?.total_users ?? stats?.totalUsers ?? stats?.cards?.totalUsers ?? (users.length || 0);
  const registeredCount = Number.parseInt(rawRegistered, 10);
  const rawLoggedIn = stats?.funnel?.loggedIn ?? stats?.funnel?.loggedin ?? stats?.funnel?.login;
  const loggedInCount = rawLoggedIn !== undefined && rawLoggedIn !== null ? Number.parseInt(rawLoggedIn, 10) : 0;

  const rawStarted = stats?.funnel?.startedVideo ?? stats?.funnel?.startedvideo ?? stats?.funnel?.started;
  const startedCount = rawStarted !== undefined && rawStarted !== null ? Number.parseInt(rawStarted, 10) : 0;

  const rawCompleted = stats?.funnel?.completedVideo ?? stats?.funnel?.completedvideo ?? stats?.funnel?.completed;
  const completedCount = rawCompleted !== undefined && rawCompleted !== null ? Number.parseInt(rawCompleted, 10) : 0;

  const maxBaseline = Math.max(1, registeredCount, loggedInCount, startedCount, completedCount);
  const loggedInPct = Math.round((loggedInCount / maxBaseline) * 100);
  const startedPct = Math.round((startedCount / maxBaseline) * 100);
  const completedPct = Math.round((completedCount / maxBaseline) * 100);

  return [
    { label: 'Registered Users', count: registeredCount, color: 'var(--accent-primary)', pct: 100 },
    { label: 'Logged In', count: loggedInCount, color: 'var(--accent-secondary)', pct: Math.min(100, loggedInPct) },
    { label: 'Started Video', count: startedCount, color: '#3b82f6', pct: Math.min(100, startedPct) },
    { label: 'Completed Video', count: completedCount, color: '#10b981', pct: Math.min(100, completedPct) }
  ];
};

const resolveTopContentData = (stats) => {
  if (Array.isArray(stats?.top_content)) return stats.top_content;
  if (Array.isArray(stats?.topContent)) return stats.topContent;
  return [];
};

const formatCompletionCell = (row) => {
  if (row.completionPercentage !== undefined) return `${row.completionPercentage}%`;
  if (row.comp) return `${row.comp}%`;
  return '0%';
};

const DEFAULT_CATEGORIES_PERF = [
  { categoryName: 'Science', videos: 25, views: '50K' },
  { categoryName: 'Finance', videos: 18, views: '42K' },
  { categoryName: 'Technology', videos: 12, views: '35K' }
];

const GEO_VIEWERS = [
  { country: 'India', pct: 45, color: 'var(--accent-primary)' },
  { country: 'USA', pct: 25, color: 'var(--accent-secondary)' },
  { country: 'UK', pct: 15, color: '#3b82f6' },
  { country: 'Others', pct: 15, color: '#a0a0ab' }
];

const DEVICE_ANALYTICS = [
  { device: 'Mobile', pct: 70, color: 'var(--accent-secondary)' },
  { device: 'Desktop', pct: 20, color: 'var(--accent-primary)' },
  { device: 'TV', pct: 10, color: '#10b981' }
];

const RECENT_ACTIVITIES = [
  { text: 'User Rahul registered', time: '10m ago' },
  { text: 'Admin uploaded new video', time: '45m ago' },
  { text: 'User Priya completed course', time: '1h ago' },
  { text: 'Subscription purchased ($9.99)', time: '2h ago' },
  { text: 'Video React JS reached 10K views', time: '5h ago' }
];

const OverviewStatsGrid = ({ t, stats, users, courses, myVideos, contentAnalytics }) => {
  const totalUsersCount = stats?.total_users || stats?.cards?.totalUsers || users.length || 0;
  const totalCoursesCount = stats?.total_courses || stats?.cards?.totalCourses || (Array.isArray(courses) ? courses.length : 0) || 0;
  const totalVideosCount = stats?.total_videos || stats?.cards?.totalVideos || (Array.isArray(myVideos) ? myVideos.length : 0) || 0;
  const totalViewsCount = stats?.total_video_views || stats?.cards?.totalViews || 0;
  const dailyWatch = getFormattedSeconds(stats?.today_watch_sec) || computeWatchMinutesFallback(contentAnalytics?.watchTimePerVideo, 1);
  const monthlyWatch = getFormattedSeconds(stats?.month_watch_sec) || computeWatchMinutesFallback(contentAnalytics?.watchTimePerVideo, 30);

  return (
    <div className="dashboard-stats-grid">
      <div className="stat-card">
        <span className="stat-label">{t('admin.statTotalUsers', 'Total Users')}</span>
        <span className="stat-value">{totalUsersCount}</span>
        <span className={isNonNegativeGrowth(stats?.users_growth_percent) ? 'stat-trend-positive' : 'stat-trend-negative'}>
          {formatGrowthBadge(stats?.users_growth_percent, '↑ 12% this month', 'this month')}
        </span>
      </div>
      <div className="stat-card">
        <span className="stat-label">{t('admin.statActiveUsers', 'Total Courses')}</span>
        <span className="stat-value">{totalCoursesCount}</span>
        <span className="stat-trend-positive">🟢 Active in catalog</span>
      </div>
      <div className="stat-card">
        <span className="stat-label">{t('admin.dashboard.totalVideosUploaded', 'Total Videos Uploaded')}</span>
        <span className="stat-value">{totalVideosCount}</span>
        <span className="stat-trend-neutral">All transcode jobs completed</span>
      </div>
      <div className="stat-card">
        <span className="stat-label">{t('admin.statTotalViews', 'Total Views')}</span>
        <span className="stat-value">{totalViewsCount}</span>
        <span className={isNonNegativeGrowth(stats?.video_views_growth_percent) ? 'stat-trend-positive' : 'stat-trend-negative'}>
          {formatGrowthBadge(stats?.video_views_growth_percent, '↑ 34% this week', 'this week')}
        </span>
      </div>
      <div className="stat-card">
        <span className="stat-label">{t('admin.dashboard.dailyWatchTime', 'Daily Watch Time')}</span>
        <span className="stat-value">{dailyWatch}</span>
        <span className={isNonNegativeGrowth(stats?.daily_watch_growth_percent) ? 'stat-trend-positive' : 'stat-trend-negative'}>
          {formatGrowthBadge(stats?.daily_watch_growth_percent, '--', 'vs yesterday')}
        </span>
      </div>
      <div className="stat-card">
        <span className="stat-label">{t('admin.dashboard.monthlyWatchTime', 'Monthly Watch Time')}</span>
        <span className="stat-value">{monthlyWatch}</span>
        <span className="stat-trend-positive">
          {stats?.monthly_target_percent ? `${stats.monthly_target_percent}% of monthly target` : '--'}
        </span>
      </div>
    </div>
  );
};

export const OverviewSection = ({
  t,
  stats,
  users,
  courses,
  myVideos,
  userAnalytics,
  contentAnalytics,
  userGrowthData,
  videoViewsTrend
}) => {
  const funnelLevels = buildFunnelLevels(stats, users);
  const topContentRows = resolveTopContentData(stats);

  return (
    <div className="animate-fade-in flex-col gap-2xl">
      <OverviewStatsGrid
        t={t}
        stats={stats}
        users={users}
        courses={courses}
        myVideos={myVideos}
        contentAnalytics={contentAnalytics}
      />

      <div className="admin-dashboard-layout">
        <div className="flex-col gap-2xl flex-min-zero">
          <div className="dashboard-charts-grid charts-grid-row">
            <div className="glass-card">
              <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>User Growth Trend</h3>
              <LineChart data={stats?.user_growth || stats?.userGrowth || userAnalytics?.registrations || userGrowthData} />
              <div style={{ display: 'flex', justifyContent: 'space-around', fontSize: '11px', color: 'var(--text-secondary)', marginTop: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <span>Daily signups: {stats?.daily_signups || stats?.dailySignups || '--'}</span>
                <span>•</span>
                <span>Monthly signups: {stats?.monthly_signups || stats?.monthlySignups || '--'}</span>
                <span>•</span>
                <span>Active users: {formatMetricValue(stats?.total_users ?? stats?.cards?.activeUsers)}</span>
              </div>
            </div>

            <div className="glass-card">
              <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>Video Performance Trend</h3>
              <LineChart data={stats?.video_views || stats?.videoViews || contentAnalytics?.viewsTrend || videoViewsTrend} />
              <div style={{ display: 'flex', justifyContent: 'space-around', fontSize: '11px', color: 'var(--text-secondary)', marginTop: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <span>Views per Day: {stats?.views_per_day_avg || stats?.viewsPerDayAvg || '850 avg'}</span>
                <span>•</span>
                <span>Watch Hours: {stats?.watch_hours_avg || stats?.watchHoursAvg || '42h avg'}</span>
              </div>
            </div>
          </div>

          <div className="glass-card">
            <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '20px' }}>User Engagement Funnel</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {funnelLevels.map((level) => {
                const barWidth = Math.max(level.pct, level.count > 0 ? 5 : 0);
                return (
                  <div key={level.label} style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 600, width: '130px' }}>{level.label}</span>
                    <div style={{ flex: 1, height: '24px', background: 'rgba(255,255,255,0.04)', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border-color)', position: 'relative' }}>
                      <div
                        style={{
                          width: `${barWidth}%`,
                          height: '100%',
                          background: `linear-gradient(90deg, ${level.color} 0%, rgba(255,255,255,0.05) 100%)`,
                          borderRadius: '12px',
                          transition: 'width 0.8s ease'
                        }}
                      />
                      <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '11px', fontWeight: 700, color: level.count > 0 ? '#fff' : 'var(--text-secondary)' }}>
                        {level.count} ({level.pct}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="glass-card">
            <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>Top Content</h3>
            <div className="table-container">
              <PaginatedTable
                headers={['Video Lesson', 'Views', 'Watch Time', 'Completion %', 'Likes']}
                data={topContentRows}
                emptyMessage="No data available"
                renderRow={(row, idx) => (
                  <tr key={row.id || idx}>
                    <td style={{ fontWeight: 600 }}>{row.videoLesson || row.title || row.video || 'N/A'}</td>
                    <td>{row.views === undefined ? 0 : row.views}</td>
                    <td>{row.watchTime || row.time || row.watch_time || '0h'}</td>
                    <td>{formatCompletionCell(row)}</td>
                    <td>{row.likes === undefined ? 0 : row.likes}</td>
                  </tr>
                )}
              />
            </div>
          </div>

          <div className="dashboard-widgets-grid">
            <div className="glass-card">
              <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>Video Categories</h3>
              <div className="table-container">
                <PaginatedTable
                  headers={['Category', 'Videos', 'Views']}
                  data={stats?.category_performance || stats?.categoryPerformance || DEFAULT_CATEGORIES_PERF}
                  emptyMessage="No category metrics found"
                  renderRow={(cat, idx) => (
                    <tr key={cat.categoryName || cat.name || idx}>
                      <td style={{ fontWeight: 600 }}>{cat.categoryName || cat.name}</td>
                      <td>{cat.videos === undefined ? cat.count : cat.videos}</td>
                      <td>{cat.views}</td>
                    </tr>
                  )}
                />
              </div>
            </div>

            <div className="glass-card">
              <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>User Performance Widget</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>Most Active Users</span>
                <div className="table-container" style={{ marginBottom: '12px' }}>
                  <table className="data-table" style={{ fontSize: '12px' }}>
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Watched</th>
                        <th>Hours</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr><td style={{ fontWeight: 600 }}>John Doe</td><td>40</td><td>25h</td></tr>
                      <tr><td style={{ fontWeight: 600 }}>Varma K.</td><td>32</td><td>18h</td></tr>
                    </tbody>
                  </table>
                </div>

                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)' }}>Inactive Users</span>
                <div className="table-container">
                  <table className="data-table" style={{ fontSize: '12px' }}>
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Last Login</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr><td style={{ fontWeight: 600 }}>User Rahul</td><td>15 Days Ago</td></tr>
                      <tr><td style={{ fontWeight: 600 }}>Priya Sharma</td><td>12 Days Ago</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '32px', minWidth: 0 }}>
          <div className="glass-card" style={{ background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.1) 0%, rgba(229, 9, 20, 0.05) 100%)', border: '1px solid var(--accent-secondary)' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px' }}>🤖 AI Insights</h3>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px', paddingLeft: '16px', lineHeight: '1.5', margin: 0 }}>
              <li><strong style={{ color: 'var(--accent-secondary)' }}>React Tutorial</strong> gaining 35% more views week-over-week.</li>
              <li>Finance category engagement dropped 12% in the last 7 days.</li>
              <li>15 active users at risk of churning in the next week.</li>
              <li>Optimal uploading window: <strong style={{ color: 'var(--accent-primary)' }}>7 PM - 9 PM</strong> (highest engagement).</li>
            </ul>
          </div>

          <div className="glass-card">
            <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '16px' }}>Geographic Viewers</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {GEO_VIEWERS.map((geo) => (
                <div key={geo.country} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 600 }}>
                    <span>{geo.country}</span>
                    <span>{geo.pct}%</span>
                  </div>
                  <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.04)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${geo.pct}%`, height: '100%', background: geo.color, borderRadius: '3px' }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card">
            <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '16px' }}>Device Analytics</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {DEVICE_ANALYTICS.map((dev) => (
                <div key={dev.device} style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '12px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: dev.color }} />
                  <span style={{ fontWeight: 600, width: '70px' }}>{dev.device}</span>
                  <div style={{ flex: 1, height: '6px', background: 'rgba(255,255,255,0.04)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${dev.pct}%`, height: '100%', background: dev.color, borderRadius: '3px' }} />
                  </div>
                  <span style={{ fontWeight: 700, minWidth: '30px', textAlign: 'right' }}>{dev.pct}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card">
            <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '16px' }}>Recent Activity</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '320px', overflowY: 'auto' }}>
              {RECENT_ACTIVITIES.map((act) => (
                <div key={act.text} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
                  <span style={{ color: 'var(--text-primary)' }}>{act.text}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '10px' }}>{act.time}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OverviewSection;
