import React from 'react';
import PaginatedTable from '../../components/PaginatedTable';
import { formatDate } from '../../utils/dateFormatter';
import { getUserStatusConfig } from '../../utils/statusConfig';
import { formatMetricValue, getMetricNumber } from '../../utils/metricFormatter';
import {
  formatDurationWatchSeconds,
  formatReportCompletionPct,
  resolveThumbnailUrl
} from './superAdminHelpers';

const filterUsersForTab = (users, activeTab) => {
  const list = Array.isArray(users) ? users : [];
  return list.filter((u) => {
    if (!u) return false;
    if (activeTab === 'users_all') return true;
    const statusConfig = getUserStatusConfig(u.status);
    if (activeTab === 'users_blocked') return statusConfig.key === 'blocked';
    if (activeTab === 'users_active') return statusConfig.key === 'active';
    if (activeTab === 'users_inactive') return statusConfig.key === 'inactive' || statusConfig.key === 'disabled';
    return true;
  });
};

export const UsersFilteredSection = ({ activeTab, users }) => {
  let title = activeTab.replaceAll('_', ' ');
  if (activeTab === 'users_all') title = 'All Users';
  else if (activeTab === 'users_blocked') title = 'Blocked Users';

  return (
    <div className="animate-fade-in glass-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h2 style={{ fontSize: '20px', textTransform: 'capitalize' }}>{title}</h2>
      </div>
      <div className="table-container">
        <PaginatedTable
          headers={['Name', 'Email', 'Mobile', 'Role', 'Status']}
          data={filterUsersForTab(users, activeTab)}
          emptyMessage="No users found"
          renderRow={(u, idx) => {
            const statusConfig = getUserStatusConfig(u.status);
            return (
              <tr key={u.id || u.user_id || idx}>
                <td style={{ fontWeight: 600 }}>{u.user_name || u.name || `User ${u.id || u.user_id || ''}`}</td>
                <td>{u.user_email || u.email || ''}</td>
                <td>{u.phonenumber || u.mobile || ''}</td>
                <td><span style={{ fontSize: '11px', textTransform: 'uppercase' }}>{u.role || 'user'}</span></td>
                <td>
                  <span className={`badge ${statusConfig.className}`} style={{ background: statusConfig.background, color: statusConfig.color }}>
                    {statusConfig.label}
                  </span>
                </td>
              </tr>
            );
          }}
        />
      </div>
    </div>
  );
};

export const UserLogsSection = ({ searchQuery, setSearchQuery, filteredActivities, useExtendedFields = false }) => (
  <div className="animate-fade-in glass-card">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
      <h2 style={{ fontSize: '20px' }}>User Watch Activity logs</h2>
      <input
        type="text"
        className="form-input"
        placeholder="Search logs..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        style={{ maxWidth: '300px' }}
      />
    </div>
    <div className="table-container">
      <PaginatedTable
        headers={['User', 'Video', 'Action', 'Date']}
        data={filteredActivities}
        emptyMessage="No activity logs found"
        renderRow={(act, index) => {
          const userVal = useExtendedFields ? (act.user_name || act.user || 'N/A') : act.user;
          const videoVal = useExtendedFields ? (act.video_name || act.video || act.videoLesson || 'N/A') : act.video;
          const actionVal = useExtendedFields ? (act.watch_activity || act.action || 'N/A') : act.action;
          const timeVal = useExtendedFields ? (act.created_at || act.time || act.timestamp || '') : act.time;
          const actionLower = String(actionVal).toLowerCase();
          const isCompleted = actionLower.includes('finished') || (useExtendedFields && actionLower.includes('completed'));

          return (
            <tr key={act.id || index}>
              <td style={{ fontWeight: 600 }}>{userVal}</td>
              <td>{videoVal}</td>
              <td>
                <span style={{ color: isCompleted ? '#10b981' : 'var(--accent-secondary)', fontWeight: 500 }}>
                  {String(actionVal).toUpperCase()}
                </span>
              </td>
              <td style={{ color: 'var(--text-secondary)' }}>{formatDate(timeVal)}</td>
            </tr>
          );
        }}
      />
    </div>
  </div>
);

export const VideoApprovalSection = ({ videos, api, fetchVideos, showSuccess, showError }) => {
  const updateStatus = async (videoId, status, successMsg, failMsg) => {
    try {
      await api.videos.update(videoId, { status });
      void fetchVideos();
      showSuccess(successMsg);
    } catch (err) {
      showError(err.message || failMsg);
    }
  };

  return (
    <div className="animate-fade-in glass-card">
      <h2 style={{ fontSize: '20px', marginBottom: '24px' }}>Video Approval Queue</h2>
      <div className="table-container">
        <PaginatedTable
          headers={['Thumbnail', 'Title', 'Category', 'Uploaded By', 'Actions']}
          data={videos.filter((v) => v.status === 'pending' || !v.status)}
          emptyMessage="No pending videos in the approval queue"
          renderRow={(v, index) => (
            <tr key={v.id || index}>
              <td>
                <img
                  src={resolveThumbnailUrl(v) || 'https://placehold.co/180x101?text=No+Thumbnail'}
                  alt="Thumb"
                  width={80}
                  height={45}
                  loading="lazy"
                  decoding="async"
                  style={{ width: '80px', height: '45px', borderRadius: '4px', aspectRatio: '16 / 9', objectFit: 'cover' }}
                  onError={(e) => { e.target.onerror = null; e.target.src = 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800'; }}
                />
              </td>
              <td style={{ fontWeight: 600 }}>{v.title}</td>
              <td>{v.category}</td>
              <td>{v.uploadedBy}</td>
              <td>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" onClick={() => { void updateStatus(v.id, 'active', 'Video approved successfully!', 'Failed to approve video'); }} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px', color: '#10b981' }}>
                    Approve
                  </button>
                  <button type="button" onClick={() => { void updateStatus(v.id, 'rejected', 'Video rejected successfully!', 'Failed to reject video'); }} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px', color: '#ef4444' }}>
                    Reject
                  </button>
                </div>
              </td>
            </tr>
          )}
        />
      </div>
    </div>
  );
};

export const ReportedContentSection = ({
  moderationReports,
  api,
  fetchModerationData,
  fetchVideos,
  showConfirmDelete,
  showSuccess,
  showError
}) => (
  <div className="animate-fade-in glass-card">
    <h2 style={{ fontSize: '20px', marginBottom: '24px' }}>Reported Content & Infractions</h2>
    <div className="table-container">
      <PaginatedTable
        headers={['Video Title', 'Reason', 'Reported By', 'Severity', 'Actions']}
        data={moderationReports?.reportedVideos || []}
        emptyMessage="No active moderation reports"
        renderRow={(rep, index) => {
          const isHigh = rep.severity === 'high';
          return (
            <tr key={rep.id || index}>
              <td style={{ fontWeight: 600 }}>{rep.videoTitle}</td>
              <td>{rep.reason}</td>
              <td>{rep.reportedBy}</td>
              <td>
                <span
                  className={`badge ${isHigh ? 'badge-disabled' : 'badge-active'}`}
                  style={{ background: isHigh ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)', color: isHigh ? '#ef4444' : '#f59e0b' }}
                >
                  {rep.severity.toUpperCase()}
                </span>
              </td>
              <td>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.moderation.resolve(rep.id, 'dismiss');
                      void fetchModerationData();
                    }}
                    className="btn btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '12px' }}
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      showConfirmDelete('Are you sure you want to delete this reported video?', async () => {
                        try {
                          await api.moderation.resolve(rep.id, 'delete');
                          void fetchModerationData();
                          void fetchVideos();
                          showSuccess('Reported video deleted successfully!');
                        } catch (err) {
                          showError(err.message || 'Failed to delete video');
                        }
                      });
                    }}
                    className="btn btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '12px', color: '#ef4444' }}
                  >
                    Delete Video
                  </button>
                </div>
              </td>
            </tr>
          );
        }}
      />
    </div>
  </div>
);

const formatPlaybackDuration = (seconds) => {
  if (!seconds) return '0s';
  const secNum = Number.parseInt(seconds, 10) || 0;
  const mins = Math.floor(secNum / 60);
  const secs = secNum % 60;
  if (mins > 0) {
    const secPart = secs > 0 ? `${secs}s` : '';
    return `${mins}m ${secPart}`;
  }
  return `${secs}s`;
};

const formatPlaybackPosition = (seconds) => {
  if (!seconds) return '00:00';
  if (typeof seconds === 'string' && seconds.includes(':')) return seconds;
  const secNum = Number.parseInt(seconds, 10) || 0;
  const mins = Math.floor(secNum / 60);
  const secs = secNum % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const pickDefinedField = (obj, keys, fallback) => {
  for (const key of keys) {
    const val = obj?.[key];
    if (val !== undefined && val !== null && val !== '') return val;
  }
  return fallback;
};

const derivePlaybackMetrics = (item) => {
  const rawCompPct = Number.parseFloat(item.completion_percentage || 0);
  const isCompleted =
    item.completed === 'Yes' ||
    item.status === true ||
    String(item.status).toLowerCase() === 'true' ||
    rawCompPct >= 95;
  const completionPct = item.completionPercentage || (item.completion_percentage ? rawCompPct.toFixed(0) : '0');
  const pctNum = Number.parseFloat(completionPct);

  return {
    userNameVal: pickDefinedField(item, ['userName', 'user_name'], 'N/A'),
    userEmailVal: pickDefinedField(item, ['userEmail', 'user_email'], 'N/A'),
    categoryVal: pickDefinedField(item, ['videoCategory', 'category_name'], 'N/A'),
    titleVal: pickDefinedField(item, ['videoTitle', 'title'], 'N/A'),
    viewsVal: item.views || 0,
    isCompleted,
    completionPct,
    progressColor: pctNum >= 95 ? '#10b981' : 'var(--accent-primary)',
    watchTimeSec: pickDefinedField(item, ['watchTime', 'watch_duration_sec'], 0),
    pauseCount: pickDefinedField(item, ['pausedCount', 'total_pause_count'], 0),
    forwardCount: pickDefinedField(item, ['forwardedCount', 'total_seek_forward'], 0),
    backwardCount: pickDefinedField(item, ['backwardCount', 'total_seek_backward'], 0),
    lastPosDisplay: isCompleted ? '100%' : formatPlaybackPosition(pickDefinedField(item, ['lastPosition', 'last_position_sec'], 0))
  };
};

export const AnalyticsPlaybackSection = ({ stats }) => (
  <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
    <div className="glass-card">
      <h3 style={{ fontSize: '18px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        👤 User Video Playback Behavior Metrics
      </h3>
      <div className="table-container" style={{ overflowX: 'auto' }}>
        <PaginatedTable
          headers={[
            'User', 'Category', 'Video',
            { label: 'Views', style: { textAlign: 'center' } },
            { label: 'Completed', style: { textAlign: 'center' } },
            'Completion %', 'Watch Time',
            { label: 'Paused', style: { textAlign: 'center' } },
            { label: 'Forwarded', style: { textAlign: 'center' } },
            { label: 'Backward', style: { textAlign: 'center' } },
            { label: 'Last Position', style: { textAlign: 'center' } }
          ]}
          data={stats?.watchHistoryDetails || []}
          emptyMessage="No playback logs registered yet"
          renderRow={(item, idx) => {
            const m = derivePlaybackMetrics(item);
            return (
              <tr key={item.id || idx}>
                <td style={{ fontWeight: 600 }}>
                  <div>{m.userNameVal}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 400 }}>{m.userEmailVal}</div>
                </td>
                <td><span className="category-tag" style={{ fontSize: '12px' }}>{m.categoryVal}</span></td>
                <td style={{ maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.titleVal}</td>
                <td style={{ textAlign: 'center', fontWeight: 600 }}>{m.viewsVal}</td>
                <td style={{ textAlign: 'center' }}>
                  <span style={{ padding: '4px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600, background: m.isCompleted ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)', color: m.isCompleted ? '#10b981' : '#ef4444' }}>
                    {m.isCompleted ? 'Yes' : 'No'}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ flex: 1, height: '6px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden', minWidth: '60px' }}>
                      <div style={{ width: `${m.completionPct}%`, height: '100%', background: m.progressColor, borderRadius: '3px' }} />
                    </div>
                    <span style={{ fontSize: '12px', fontWeight: 600 }}>{m.completionPct}%</span>
                  </div>
                </td>
                <td style={{ fontWeight: 500 }}>{formatPlaybackDuration(m.watchTimeSec)}</td>
                <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)' }}>{m.pauseCount}</td>
                <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)' }}>{m.forwardCount}</td>
                <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)' }}>{m.backwardCount}</td>
                <td style={{ textAlign: 'center', fontWeight: 600, fontFamily: 'monospace' }}>{m.lastPosDisplay}</td>
              </tr>
            );
          }}
        />
      </div>
    </div>
  </div>
);

export const SubscriptionPlansSection = ({
  plans,
  setEditingPlan,
  setPlanForm,
  setShowPlanModal,
  showConfirmDelete,
  api,
  fetchSubscriptionData,
  showSuccess,
  showError
}) => (
  <div className="animate-fade-in glass-card">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
      <h2 style={{ fontSize: '20px' }}>Subscription Plans</h2>
      <button
        type="button"
        onClick={() => {
          setEditingPlan(null);
          setPlanForm({ name: '', price: '', durationDays: 30, features: '' });
          setShowPlanModal(true);
        }}
        className="btn btn-primary"
        style={{ padding: '8px 16px', fontSize: '13px' }}
      >
        + Create Plan
      </button>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
      {plans.map((plan) => (
        <div key={plan.id} className="glass-card" style={{ border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{plan.name}</h3>
            <span style={{ fontSize: '24px', fontWeight: 800, color: 'var(--accent-secondary)' }}>₹{plan.price}</span>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '16px' }}>for {plan.durationDays} Days</p>
            <ul style={{ paddingLeft: '20px', fontSize: '13px', lineHeight: '1.6' }}>
              {plan.features?.map((feat) => <li key={`${plan.id}-${feat}`}>{feat}</li>)}
            </ul>
          </div>
          <div style={{ display: 'flex', gap: '8px', marginTop: '24px' }}>
            <button
              type="button"
              onClick={() => {
                setEditingPlan(plan);
                setPlanForm({ name: plan.name, price: plan.price, durationDays: plan.durationDays, features: plan.features?.join(', ') || '' });
                setShowPlanModal(true);
              }}
              className="btn btn-secondary"
              style={{ padding: '6px 12px', fontSize: '12px', flex: 1 }}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                showConfirmDelete('Are you sure you want to delete this plan?', async () => {
                  try {
                    await api.plans.delete(plan.id);
                    void fetchSubscriptionData();
                    showSuccess('Plan deleted successfully!');
                  } catch (err) {
                    showError(err.message || 'Failed to delete plan');
                  }
                });
              }}
              className="btn"
              style={{ padding: '6px 12px', fontSize: '12px', backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444', border: 'none', flex: 1 }}
            >
              Delete
            </button>
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const SubscriptionsListSection = ({ activeTab, subscriptions }) => {
  const rows = (activeTab === 'subs_active' ? subscriptions.active : subscriptions.expired) || [];
  return (
    <div className="animate-fade-in glass-card">
      <h2 style={{ fontSize: '20px', marginBottom: '24px', textTransform: 'capitalize' }}>
        {activeTab.replaceAll('_', ' ')}
      </h2>
      <div className="table-container">
        <PaginatedTable
          headers={['User Name', 'Plan Name', 'Start Date', 'End Date', 'Status']}
          data={rows}
          emptyMessage="No subscription records found"
          renderRow={(sub, i) => {
            const isSubActive = sub.status === 'active';
            return (
              <tr key={sub.id || `${sub.userName || 'sub'}-${sub.planName || ''}-${i}`}>
                <td style={{ fontWeight: 600 }}>{sub.userName}</td>
                <td>{sub.planName}</td>
                <td>{sub.startDate}</td>
                <td>{sub.endDate}</td>
                <td>
                  <span className={`badge ${isSubActive ? 'badge-active' : 'badge-disabled'}`}>
                    {String(sub.status || '').toUpperCase()}
                  </span>
                </td>
              </tr>
            );
          }}
        />
      </div>
    </div>
  );
};

const renderUserActivityReportRow = (item, idx) => {
  const formattedComp = formatReportCompletionPct(item);
  let formattedWatchTime = item.watchTime || item.watch_time;
  if (!formattedWatchTime || !Number.isNaN(Number(formattedWatchTime))) {
    const sec = item.watch_duration_sec ?? item.watch_duration ?? item.watch_sec ?? item.watch_time;
    formattedWatchTime = formatDurationWatchSeconds(sec, '0h 0m');
  }
  return (
    <tr key={item.id || idx}>
      <td style={{ fontWeight: 600 }}>{item.user_name || item.user || item.name || item.userName || '—'}</td>
      <td><span className="badge badge-active" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' }}>{item.plan || item.status || item.subscription_plan || 'Basic'}</span></td>
      <td>{item.course_started ?? item.courses_started ?? item.coursesStarted ?? 0}</td>
      <td>{item.course_completed ?? item.courses_completed ?? item.coursesCompleted ?? 0}</td>
      <td>{item.video_watched ?? item.videos_watched ?? item.videosWatched ?? item.videos_count ?? 0}</td>
      <td>{formattedWatchTime}</td>
      <td style={{ fontWeight: 700, color: '#10b981' }}>{formattedComp}</td>
      <td>{item.last_login || item.lastLogin || '—'}</td>
    </tr>
  );
};

const renderVideoPerformanceReportRow = (item, idx) => {
  const formattedComp = formatReportCompletionPct(item);
  let formattedWatchTime = item.watchTime;
  const numericWatch = !formattedWatchTime || (!Number.isNaN(Number(formattedWatchTime)) && item.watch_duration_sec !== undefined);
  if (numericWatch) {
    const sec = item.watch_duration_sec ?? item.watch_duration ?? item.watch_sec ?? item.watch_time;
    formattedWatchTime = formatDurationWatchSeconds(sec, item.watch_time || '0m');
  }
  const isCompleted = String(item.status || '').toLowerCase() === 'completed';

  return (
    <tr key={item.id || idx}>
      <td style={{ fontWeight: 600 }}>{item.user_name || item.user || item.name || item.userName || '—'}</td>
      <td>{item.category_name || item.category || '—'}</td>
      <td style={{ fontWeight: 600 }}>{item.video || item.video_name || item.title || item.video_title || '—'}</td>
      <td>{item.views ?? item.views_count ?? 0}</td>
      <td><span className={`badge ${isCompleted ? 'badge-active' : 'badge-disabled'}`}>{item.status || 'Active'}</span></td>
      <td style={{ color: '#10b981', fontWeight: 700 }}>{formattedComp}</td>
      <td>{formattedWatchTime}</td>
    </tr>
  );
};

const renderRevenueReportRow = (item, idx) => {
  const isSuccess = String(item.status || '').toLowerCase() === 'success';
  return (
    <tr key={item.id || item.transactionId || idx}>
      <td>{item.paymentDate || item.payment_date || item.date || '—'}</td>
      <td><code>{item.invoiceNo || item.invoice_no || '—'}</code></td>
      <td><code>{item.transactionId || item.transaction_id || item.id || '—'}</code></td>
      <td style={{ fontWeight: 600 }}>{item.user || item.userName || item.name || '—'}</td>
      <td>{item.plan || item.plan_name || '—'}</td>
      <td>{item.amount || '₹0'}</td>
      <td>{item.discount || '₹0'}</td>
      <td>{item.tax || '₹0'}</td>
      <td style={{ fontWeight: 700, color: '#10b981' }}>{item.netAmount || item.net_amount || '₹0'}</td>
      <td>{item.paymentMethod || item.payment_method || '—'}</td>
      <td>{item.gateway || '—'}</td>
      <td><span className={`badge ${isSuccess ? 'badge-active' : 'badge-disabled'}`}>{item.status || 'Success'}</span></td>
    </tr>
  );
};

const renderSubscriptionReportRow = (item, idx) => {
  const isActive = String(item.status || '').toLowerCase() === 'active';
  const daysRem = pickDefinedField(item, ['daysRemaining', 'days_remaining'], 0);
  return (
    <tr key={item.id || idx}>
      <td style={{ fontWeight: 600 }}>{pickDefinedField(item, ['userName', 'user_name', 'name', 'user'], '—')}</td>
      <td><a href={`mailto:${item.email}`} style={{ color: '#3b82f6' }}>{item.email || '—'}</a></td>
      <td><span className="badge badge-active" style={{ background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6' }}>{item.plan || '—'}</span></td>
      <td>{pickDefinedField(item, ['billingCycle', 'billing_cycle'], '—')}</td>
      <td>{item.amount || '₹0'}</td>
      <td>{item.currency || 'INR'}</td>
      <td>{pickDefinedField(item, ['startDate', 'start_date'], '—')}</td>
      <td>{pickDefinedField(item, ['expiryDate', 'expiry_date', 'end_date'], '—')}</td>
      <td><span className={`badge ${isActive ? 'badge-active' : 'badge-disabled'}`}>{item.status || 'Active'}</span></td>
      <td><span className="badge badge-active">{pickDefinedField(item, ['paymentStatus', 'payment_status'], 'Paid')}</span></td>
      <td>{pickDefinedField(item, ['paymentMethod', 'payment_method'], '—')}</td>
      <td>{pickDefinedField(item, ['autoRenewal', 'auto_renewal'], 'No')}</td>
      <td style={{ fontWeight: 700, color: daysRem > 0 ? '#10b981' : '#f5222d' }}>{daysRem}</td>
      <td>{pickDefinedField(item, ['createdBy', 'created_by'], 'Admin')}</td>
    </tr>
  );
};

const REPORT_TITLES = {
  user_activity: 'User Activity Report',
  video_performance: 'Video Performance Report',
  revenue: 'Revenue Report',
  subsription: 'Subscription Report'
};

export const SuperAdminReportsSection = ({
  selectedReportType,
  setSelectedReportType,
  selectedAdminId,
  fetchReportData,
  reportData,
  reportLoading
}) => (
  <div className="animate-fade-in glass-card" aria-busy={reportLoading}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
      <h2 style={{ fontSize: '20px', margin: 0 }}>{REPORT_TITLES[selectedReportType] || 'Report'}</h2>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <label htmlFor="superAdminReportSelect" style={{ fontWeight: 600, fontSize: '14px', color: 'var(--text-secondary)' }}>
          Report:
        </label>
        <select
          id="superAdminReportSelect"
          name="report"
          value={selectedReportType}
          onChange={(e) => {
            const val = e.target.value;
            setSelectedReportType(val);
            void fetchReportData(val, selectedAdminId);
          }}
          className="form-input"
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            minWidth: '220px',
            background: 'var(--bg-tertiary, #f5f5f5)',
            color: 'var(--text-primary, #333333)',
            border: '1px solid var(--border-color, #dddddd)',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          <option value="user_activity">User Activity</option>
          <option value="video_performance">Video Performance</option>
          <option value="revenue">Revenue</option>
          <option value="subsription">Subscription</option>
        </select>
      </div>
    </div>

    <div className="table-container">
      {selectedReportType === 'user_activity' && (
        <PaginatedTable
          headers={['User', 'Plan', 'Courses Started', 'Courses Completed', 'Videos Watched', 'Watch Time', 'Completion %', 'Last Login']}
          data={reportData || []}
          emptyMessage="No details available"
          renderRow={renderUserActivityReportRow}
        />
      )}
      {selectedReportType === 'video_performance' && (
        <PaginatedTable
          headers={['User', 'Category', 'Video', 'Views', 'Status', 'Compte %', 'Watch Time']}
          data={reportData || []}
          emptyMessage="No details available"
          renderRow={renderVideoPerformanceReportRow}
        />
      )}
      {selectedReportType === 'revenue' && (
        <PaginatedTable
          headers={['Payment Date', 'Invoice No', 'Transaction ID', 'User', 'Plan', 'Amount', 'Discount', 'Tax', 'Net Amount', 'Payment Method', 'Gateway', 'Status']}
          data={reportData || []}
          emptyMessage="No details available"
          renderRow={renderRevenueReportRow}
        />
      )}
      {selectedReportType === 'subsription' && (
        <PaginatedTable
          headers={['User Name', 'Email', 'Plan', 'Billing Cycle', 'Amount', 'Currency', 'Start Date', 'Expiry Date', 'Status', 'Payment Status', 'Payment Method', 'Auto Renewal', 'Days Remaining', 'Created By']}
          data={reportData || []}
          emptyMessage="No details available"
          renderRow={renderSubscriptionReportRow}
        />
      )}
    </div>
  </div>
);

export const NotificationsCampaignSection = ({ activeTab, api, showSuccess, showError }) => (
  <div className="animate-fade-in glass-card" style={{ maxWidth: '540px', margin: '0 auto' }}>
    <h2 style={{ fontSize: '20px', marginBottom: '24px', textTransform: 'capitalize' }}>
      Send {activeTab.replace('notif_', '').toUpperCase()} Campaign
    </h2>
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.target;
        try {
          await api.notifications.sendCampaign(activeTab.replace('notif_', ''), form.title.value, form.message.value);
          showSuccess('Campaign dispatched successfully!');
          form.reset();
        } catch (err) {
          showError(err.message || 'Failed to send campaign');
        }
      }}
    >
      <div className="form-group">
        <label htmlFor="campaign-title" className="form-label">Campaign Title</label>
        <input id="campaign-title" type="text" name="title" className="form-input" required placeholder="e.g. New course added!" />
      </div>
      <div className="form-group">
        <label htmlFor="campaign-message" className="form-label">Message Body</label>
        <textarea id="campaign-message" name="message" className="form-input" rows="4" required placeholder="Type campaign content here..." style={{ resize: 'none' }} />
      </div>
      <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '24px' }}>
        Send Notification
      </button>
    </form>
  </div>
);

export const RealtimeMonitoringSection = ({ serverMonitoring, liveStreams, systemAlerts, securityMonitoring }) => (
  <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '24px' }}>
      <div className="glass-card">
        <h4 style={{ marginBottom: '12px' }}>CPU Load</h4>
        <div style={{ width: '100%', height: '12px', background: 'rgba(255,255,255,0.05)', borderRadius: '6px', overflow: 'hidden' }}>
          <div style={{ width: `${getMetricNumber(serverMonitoring?.cpuUsage, 0)}%`, height: '100%', background: '#3b82f6' }} />
        </div>
        <span style={{ fontSize: '13px', marginTop: '8px', display: 'block' }}>{formatMetricValue(serverMonitoring?.cpuUsage, { suffix: '% Core Usage' })}</span>
      </div>
      <div className="glass-card">
        <h4 style={{ marginBottom: '12px' }}>RAM Usage</h4>
        <div style={{ width: '100%', height: '12px', background: 'rgba(255,255,255,0.05)', borderRadius: '6px', overflow: 'hidden' }}>
          <div style={{ width: `${getMetricNumber(serverMonitoring?.ramUsage, 0)}%`, height: '100%', background: '#10b981' }} />
        </div>
        <span style={{ fontSize: '13px', marginTop: '8px', display: 'block' }}>{formatMetricValue(serverMonitoring?.ramUsage, { suffix: '% Allocated' })}</span>
      </div>
      <div className="glass-card">
        <h4 style={{ marginBottom: '12px' }}>AWS S3 Storage</h4>
        <div style={{ width: '100%', height: '12px', background: 'rgba(255,255,255,0.05)', borderRadius: '6px', overflow: 'hidden' }}>
          <div style={{ width: `${getMetricNumber(serverMonitoring?.storageUsage, 0)}%`, height: '100%', background: '#f59e0b' }} />
        </div>
        <span style={{ fontSize: '13px', marginTop: '8px', display: 'block' }}>{formatMetricValue(serverMonitoring?.storageUsage, { suffix: '% Primary Bucket Capacity' })}</span>
      </div>
    </div>

    <div className="glass-card">
      <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>Streaming Health Indicators</h3>
      <div className="table-container">
        <PaginatedTable
          headers={['Stream Title', 'Viewers', 'Bitrate', 'FPS', 'Status']}
          data={liveStreams}
          emptyMessage="No active live streams"
          renderRow={(stream, index) => (
            <tr key={stream.id || index}>
              <td style={{ fontWeight: 600 }}>{stream.title}</td>
              <td>{stream.viewers} Concurrent</td>
              <td style={{ color: 'var(--accent-secondary)', fontWeight: 600 }}>{stream.bitrateKbps} Kbps</td>
              <td>{stream.fps} FPS</td>
              <td><span className="badge badge-active" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>LIVE</span></td>
            </tr>
          )}
        />
      </div>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '24px' }}>
      <div className="glass-card" style={{ background: 'rgba(239, 68, 68, 0.02)', border: '1px solid #ef4444' }}>
        <h3 style={{ fontSize: '16px', color: '#ef4444', marginBottom: '16px' }}>System Warning Banners</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {systemAlerts.map((alert) => {
            const sevColor = alert.severity === 'high' ? '#ef4444' : '#f59e0b';
            return (
              <div key={alert.id} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(239, 68, 68, 0.1)', paddingBottom: '8px' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: '13px' }}>{alert.type}</strong>
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{alert.message}</span>
                </div>
                <span style={{ fontSize: '10px', textTransform: 'uppercase', color: sevColor }}>{alert.severity}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="glass-card">
        <h3 style={{ fontSize: '16px', marginBottom: '16px' }}>Security & Failed Login Attempts</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '13px' }}>
            <span>Failed Logins Today: </span>
            <strong style={{ color: 'var(--accent-primary)' }}>{securityMonitoring?.failedLogins || 0}</strong>
          </div>
          <div>
            <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Blocked IPs:</span>
            <ul style={{ fontSize: '12px', paddingLeft: '20px', marginTop: '6px' }}>
              {securityMonitoring?.blockedIps?.map((ip) => <li key={ip}><code>{ip}</code></li>)}
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
);

export const PlatformSettingsSection = ({ activeTab, settings, setSettings, api, showSuccess, showError }) => (
  <div className="animate-fade-in glass-card" style={{ maxWidth: '540px', margin: '0 auto' }}>
    <h2 style={{ fontSize: '20px', marginBottom: '24px', textTransform: 'capitalize' }}>
      {activeTab.replace('set_', '').replaceAll('_', ' ')} Settings
    </h2>
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api.settings.update(settings);
          showSuccess('Settings updated successfully!');
        } catch (err) {
          showError(err.message || 'Failed to update settings');
        }
      }}
    >
      {activeTab === 'set_general' && (
        <>
          <div className="form-group">
            <label htmlFor="setting-default-quality" className="form-label">Default Streaming Quality</label>
            <select
              id="setting-default-quality"
              className="form-input"
              value={settings.defaultQuality || '1080p'}
              onChange={(e) => setSettings({ ...settings, defaultQuality: e.target.value })}
            >
              <option value="1080p">1080p (Full HD)</option>
              <option value="720p">720p (HD)</option>
              <option value="480p">480p (Standard)</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="setting-cdn-provider" className="form-label">CDN Provider</label>
            <input
              id="setting-cdn-provider"
              type="text"
              className="form-input"
              value={settings.cdnProvider || 'Cloudflare'}
              onChange={(e) => setSettings({ ...settings, cdnProvider: e.target.value })}
            />
          </div>
        </>
      )}
      {activeTab === 'set_branding' && (
        <div className="form-group">
          <label htmlFor="setting-app-name" className="form-label">App Title Name</label>
          <input
            id="setting-app-name"
            type="text"
            className="form-input"
            value={settings.appName || 'LurnAx'}
            onChange={(e) => setSettings({ ...settings, appName: e.target.value })}
          />
        </div>
      )}
      {activeTab === 'set_gateway' && (
        <div className="form-group">
          <label htmlFor="setting-gateway-key" className="form-label">Payment Gateway Key</label>
          <input
            id="setting-gateway-key"
            type="text"
            className="form-input"
            value={settings.gatewayKey || 'pk_test_1234567890'}
            onChange={(e) => setSettings({ ...settings, gatewayKey: e.target.value })}
          />
        </div>
      )}
      {activeTab !== 'set_general' && activeTab !== 'set_branding' && activeTab !== 'set_gateway' && (
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
          Additional configuration properties for **{activeTab.replace('set_', '').toUpperCase()}** are handled automatically.
        </p>
      )}
      <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '24px' }}>
        Save Settings Configuration
      </button>
    </form>
  </div>
);

export const FallbackSuperAdminSection = ({ activeTab, showSuccess }) => (
  <div className="glass-card animate-fade-in" style={{ padding: '32px' }}>
    <h2 style={{ fontSize: '20px', marginBottom: '12px', textTransform: 'capitalize' }}>
      {activeTab
        .replaceAll('_', ' ')
        .replace('admins', 'Admin')
        .replace('users', 'User')
        .replace('content', 'Content')
        .replace('subs', 'Subscription')
        .replace('notif', 'Notification')
        .replace('sec', 'Security')
        .replace('rep', 'Report')
        .replace('set', 'Settings')
        .replace('sys', 'System')
        .replace('supp', 'Support')}{' '}
      Module
    </h2>
    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '24px' }}>
      This page represents the dedicated portal for **{activeTab.replaceAll('_', ' ').toUpperCase()}**. Full mock details, telemetry records, and security compliance metrics are synchronized with the cloud core.
    </p>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px', marginTop: '24px' }}>
      <div className="glass-card" style={{ background: 'var(--bg-tertiary)', border: 'none' }}>
        <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px' }}>Status Parameters</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Module Status:</span>
            <span style={{ color: '#10b981', fontWeight: 700 }}>ACTIVE</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Encryption:</span>
            <span>AES-256 Enabled</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Database Cluster:</span>
            <span>Healthy (Primary)</span>
          </div>
        </div>
      </div>

      <div className="glass-card" style={{ background: 'var(--bg-tertiary)', border: 'none' }}>
        <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px' }}>Operations</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button type="button" className="btn btn-primary" style={{ fontSize: '12px', padding: '8px 12px' }} onClick={() => showSuccess(`${activeTab} execution triggered successfully!`)}>
            Trigger Task Run
          </button>
          <button type="button" className="btn btn-secondary" style={{ fontSize: '12px', padding: '8px 12px' }} onClick={() => showSuccess('Report generated and queued for export.')}>
            Generate Module Report
          </button>
        </div>
      </div>
    </div>
  </div>
);
