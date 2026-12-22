import React from 'react';
import PaginatedTable from '../../components/PaginatedTable';
import { getCurrentUser } from '../../services/api';
import {
  getAssignedAdminName,
  resolveMediaUrl,
  resolveSourceMeta,
  resolveThumbnailUrl
} from './adminHelpers';

const filterItemsCreatedByUser = (items, flagKeys) => {
  const currentUser = getCurrentUser();
  const currentUserId = String(currentUser?.id || currentUser?.user_id || currentUser?.admin_id || currentUser?.client_id || '').trim();
  const currentUsername = String(currentUser?.username || currentUser?.name || currentUser?.email || '').trim().toLowerCase();

  return (items || []).filter((item) => {
    const creatorId = String(item.uploadedBy || item.created_by || item.admin_id || item.client_id || item.assigned_admin || '').trim();
    const creatorName = String(item.uploaded_by_name || item.creator_name || item.author_name || '').trim().toLowerCase();
    return (
      (currentUserId && creatorId === currentUserId) ||
      (currentUsername && creatorName === currentUsername) ||
      flagKeys.some((key) => String(item[key]) === 'true') ||
      creatorId === 'u-author' ||
      creatorId === 'author'
    );
  });
};

const getVideoActionStyles = (isRestricted) => ({
  editBtn: {
    padding: '6px 12px',
    fontSize: '12px',
    backgroundColor: isRestricted ? '#94a3b8' : '#f59e0b',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    cursor: isRestricted ? 'not-allowed' : 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    opacity: isRestricted ? 0.65 : 1
  },
  deleteBtn: {
    padding: '6px 12px',
    fontSize: '12px',
    border: 'none',
    backgroundColor: isRestricted ? 'rgba(148, 163, 184, 0.15)' : 'rgba(239, 68, 68, 0.1)',
    color: isRestricted ? '#94a3b8' : '#ef4444',
    cursor: isRestricted ? 'not-allowed' : 'pointer',
    opacity: isRestricted ? 0.65 : 1
  }
});

const pickFirstText = (obj, keys, fallback = '') => {
  for (const key of keys) {
    if (obj[key]) return obj[key];
  }
  return fallback;
};

const deriveVideoRowMeta = (video, isSuperAdminView, t) => {
  const thumbUrl = resolveThumbnailUrl(video) || 'https://placehold.co/180x101?text=No+Thumbnail';
  const visLower = String(video.visibility || '').toLowerCase();
  const isPublic = visLower === 'scheduler' || visLower === 'public';
  const clientName = isSuperAdminView ? pickFirstText(video, ['client_name', 'clientName', 'client']) : '';
  const uploadedByVal = pickFirstText(
    video,
    ['uploaded_by', 'uploaded_by_name', 'uploadedBy', 'author_name', 'creator_name', 'author', 'created_by'],
    '-'
  );
  const { rawSource } = resolveSourceMeta(video);
  const isRestricted = !isSuperAdminView && rawSource === '1';
  const assignedAdmin = getAssignedAdminName(video);
  const isAssigned = Boolean(assignedAdmin || pickFirstText(video, ['assigned_admin', 'admin_id', 'client_id', 'assigned_admin_name']));
  return {
    thumbUrl,
    isPublic,
    clientName,
    uploadedByVal,
    assignedAdmin,
    isAssigned,
    actionStyles: getVideoActionStyles(isRestricted),
    editTitle: isRestricted ? 'Platform Video (Source 1): View only' : 'Edit',
    deleteTitle: isRestricted ? 'Platform Video (Source 1): View only' : t('admin.deleteBtn')
  };
};

const VideoTableRow = ({
  video,
  index,
  t,
  isSuperAdminView,
  hideAssignAdminColumn,
  setReviewVideo,
  handleEditVideo,
  handleAssignButtonClick,
  handleDeleteVideo
}) => {
  const {
    thumbUrl,
    isPublic,
    clientName,
    uploadedByVal,
    assignedAdmin,
    isAssigned,
    actionStyles,
    editTitle,
    deleteTitle
  } = deriveVideoRowMeta(video, isSuperAdminView, t);

  const handleRowKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setReviewVideo(video);
    }
  };

  return (
    <tr
      key={video.id || index}
      tabIndex={0}
      onClick={() => setReviewVideo(video)}
      onKeyDown={handleRowKeyDown}
      style={{ cursor: 'pointer' }}
    >
      <td>
        <img
          src={thumbUrl}
          alt={video.title || 'Video'}
          width={80}
          height={45}
          loading="lazy"
          decoding="async"
          style={{ width: '80px', height: '45px', borderRadius: '4px', aspectRatio: '16 / 9', objectFit: 'cover' }}
          onError={(e) => {
            e.target.onerror = null;
            e.target.src = 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800';
          }}
        />
      </td>
      <td style={{ fontWeight: 600 }}>{video.title || 'Untitled'}</td>
      <td>{video.category || 'Uncategorized'}</td>
      <td>{video.views || 0}</td>
      <td>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span className={`badge ${isPublic ? 'badge-active' : 'badge-disabled'}`}>
            {String(video.visibility || 'Public').toUpperCase()}
          </span>
          {!isPublic && Boolean(clientName) && (
            <span style={{ fontSize: '11px', color: 'var(--text-secondary, #64748b)', fontWeight: 500, textTransform: 'lowercase' }}>
              {String(clientName).toLowerCase()}
            </span>
          )}
        </div>
      </td>
      {!hideAssignAdminColumn && (
        <td style={{ color: 'var(--accent-secondary)', fontWeight: 500 }}>
          {assignedAdmin || 'None'}
        </td>
      )}
      <td style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{uploadedByVal}</td>
      <td role="presentation" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" onClick={() => handleEditVideo(video)} className="btn btn-warning" title={editTitle} style={actionStyles.editBtn}>
            ✏️ Edit
          </button>
          <button type="button" onClick={() => setReviewVideo(video)} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }}>
            {t('admin.playReviewBtn')}
          </button>
          {!hideAssignAdminColumn && (
            <button type="button" onClick={() => handleAssignButtonClick(video, 'video')} className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }}>
              {isAssigned ? 'Re-Assign' : 'Assign'}
            </button>
          )}
          <button type="button" onClick={() => handleDeleteVideo(video)} className="btn" title={deleteTitle} style={actionStyles.deleteBtn}>
            {t('admin.deleteBtn')}
          </button>
        </div>
      </td>
    </tr>
  );
};

const SubTabFilterButtons = ({ subTab, setSubTab, firstKey, firstLabel, firstIcon, secondKey, secondLabel, secondIcon }) => (
  <div style={{ display: 'flex', gap: '8px', background: 'rgba(0,0,0,0.2)', padding: '4px', borderRadius: '10px' }}>
    {[
      { key: firstKey, label: firstLabel, icon: firstIcon },
      { key: secondKey, label: secondLabel, icon: secondIcon }
    ].map((tab) => {
      const isActive = subTab === tab.key;
      return (
        <button
          key={tab.key}
          type="button"
          onClick={() => setSubTab(tab.key)}
          style={{
            padding: '8px 18px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: '600',
            cursor: 'pointer',
            border: 'none',
            backgroundColor: isActive ? 'var(--accent-color, #e50914)' : 'transparent',
            color: isActive ? '#ffffff' : 'var(--text-secondary, #94a3b8)',
            transition: 'all 0.2s ease',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <i className={tab.icon} /> {tab.label}
        </button>
      );
    })}
  </div>
);

const resolveRoleFilteredDataset = ({ isAuthorAdminUser, subTab, personalKey, personalList, assignedList, defaultList }) => {
  if (!isAuthorAdminUser) return defaultList;
  if (subTab !== personalKey) return assignedList;
  return personalList.length > 0 ? personalList : defaultList;
};

export const UploadedVideosSection = ({
  t,
  loading,
  isAuthorAdminUser,
  isSuperAdminView,
  hideAssignAdminColumn,
  videoSubTab,
  setVideoSubTab,
  assignedVideos,
  myPersonalVideos,
  myVideos,
  setReviewVideo,
  handleEditVideo,
  handleAssignButtonClick,
  handleDeleteVideo
}) => {
  const baseVideos = myVideos || [];
  const assignedList = assignedVideos?.length > 0 ? assignedVideos : baseVideos;
  const myVideosList = myPersonalVideos?.length > 0 ? myPersonalVideos : filterItemsCreatedByUser(baseVideos, ['is_my_video', 'isMyVideo']);
  const activeTableData = resolveRoleFilteredDataset({
    isAuthorAdminUser,
    subTab: videoSubTab,
    personalKey: 'my_videos',
    personalList: myVideosList,
    assignedList,
    defaultList: baseVideos
  });

  let emptyMessage = 'No uploaded videos found';
  if (isAuthorAdminUser) {
    emptyMessage = videoSubTab === 'my_videos' ? 'No personal uploaded videos found' : 'No assigned videos found';
  }

  const headers = hideAssignAdminColumn
    ? ['Thumbnail', t('admin.uploadTitle'), t('admin.tableCategory'), t('admin.tableViews'), 'Visibility', 'Uploaded By', t('admin.tableActions')]
    : ['Thumbnail', t('admin.uploadTitle'), t('admin.tableCategory'), t('admin.tableViews'), 'Visibility', 'ASSIGN AUTHOR', 'Uploaded By', t('admin.tableActions')];

  return (
    <div className="animate-fade-in glass-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <h2 style={{ fontSize: '20px', margin: 0 }}>Uploaded Videos</h2>
        {isAuthorAdminUser && (
          <SubTabFilterButtons
            subTab={videoSubTab}
            setSubTab={setVideoSubTab}
            firstKey="assigned"
            firstLabel={`Assigned Videos (${assignedList.length})`}
            firstIcon="fa-solid fa-list-check"
            secondKey="my_videos"
            secondLabel={`My Videos (${myVideosList.length})`}
            secondIcon="fa-solid fa-video"
          />
        )}
      </div>

      <div className="table-container">
        <PaginatedTable
          headers={headers}
          data={activeTableData}
          loading={loading}
          emptyMessage={emptyMessage}
          renderRow={(video, index) => (
            <VideoTableRow
              key={video.id || index}
              video={video}
              index={index}
              t={t}
              isSuperAdminView={isSuperAdminView}
              hideAssignAdminColumn={hideAssignAdminColumn}
              setReviewVideo={setReviewVideo}
              handleEditVideo={handleEditVideo}
              handleAssignButtonClick={handleAssignButtonClick}
              handleDeleteVideo={handleDeleteVideo}
            />
          )}
        />
      </div>
    </div>
  );
};

const getCourseLessonsCount = (course) => {
  if (course.totalLessons || course.lessons) return course.totalLessons || course.lessons;
  if (!Array.isArray(course.chapters)) return course.videos || 0;
  return course.chapters.reduce((acc, ch) => {
    let len = 0;
    if (Array.isArray(ch.videos)) len = ch.videos.length;
    else if (Array.isArray(ch.lessons)) len = ch.lessons.length;
    return acc + len;
  }, 0);
};

const deriveCourseRowMeta = (course, isSuperAdminView, t) => {
  const displayTitle = pickFirstText(course, ['course_title', 'title'], 'Untitled Course');
  const rawBanner = pickFirstText(course, ['banner', 'banner_image', 'thumbnail', 'thumbnailUrl', 'thumbnail_image']);
  const { rawSource } = resolveSourceMeta(course);
  const isRestrictedCourse = !isSuperAdminView && rawSource === '1';
  const assignedAdmin = getAssignedAdminName(course);
  return {
    displayTitle,
    courseBanner: resolveMediaUrl(rawBanner),
    chaptersCount: Array.isArray(course.chapters) ? course.chapters.length : (course.totalChapters || course.chapters || 0),
    lessonsCount: getCourseLessonsCount(course),
    assignedAdmin,
    isAssigned: Boolean(assignedAdmin || pickFirstText(course, ['assigned_admin', 'admin_id', 'client_id', 'assigned_admin_name'])),
    actionStyles: getVideoActionStyles(isRestrictedCourse),
    editTitle: isRestrictedCourse ? 'Platform Course (Source 1): View only' : 'Edit Course',
    deleteTitle: isRestrictedCourse ? 'Platform Course (Source 1): View only' : t('admin.deleteBtn', 'Delete')
  };
};

const CourseTableRow = ({
  course,
  index,
  t,
  isSuperAdminView,
  hideAssignAdminColumn,
  handleEditCourse,
  handleViewCourseDetails,
  handleAssignButtonClick,
  handleDeleteCourse
}) => {
  const {
    displayTitle,
    courseBanner,
    chaptersCount,
    lessonsCount,
    assignedAdmin,
    isAssigned,
    actionStyles,
    editTitle,
    deleteTitle
  } = deriveCourseRowMeta(course, isSuperAdminView, t);

  return (
    <tr key={course.id || displayTitle || index}>
      <td>
        {courseBanner ? (
          <img
            src={courseBanner}
            alt={displayTitle}
            width={80}
            height={45}
            loading="lazy"
            decoding="async"
            style={{ width: '80px', height: '45px', objectFit: 'cover', borderRadius: '4px', aspectRatio: '16 / 9' }}
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800';
            }}
          />
        ) : (
          <div style={{ width: '80px', height: '45px', borderRadius: '4px', backgroundColor: '#18181b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', color: '#a1a1aa' }}>
            🎬
          </div>
        )}
      </td>
      <td style={{ fontWeight: 'bold' }}>{displayTitle}</td>
      <td>{course.instructor || 'N/A'}</td>
      <td>{course.category || 'N/A'}</td>
      <td>{chaptersCount}</td>
      <td>{lessonsCount}</td>
      {!hideAssignAdminColumn && (
        <td style={{ color: 'var(--accent-secondary)', fontWeight: 500 }}>{assignedAdmin || 'None'}</td>
      )}
      <td>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" className="btn btn-warning" title={editTitle} style={actionStyles.editBtn} onClick={() => handleEditCourse(course)}>
            ✏️ Edit
          </button>
          <button type="button" className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleViewCourseDetails(course)}>
            View Details
          </button>
          {!hideAssignAdminColumn && (
            <button type="button" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => handleAssignButtonClick(course, 'course')}>
              {isAssigned ? 'Re-Assign' : 'Assign'}
            </button>
          )}
          <button type="button" className="btn" title={deleteTitle} style={actionStyles.deleteBtn} onClick={() => handleDeleteCourse(course)}>
            {t('admin.deleteBtn', 'Delete')}
          </button>
        </div>
      </td>
    </tr>
  );
};

export const AllCoursesSection = ({
  t,
  loadingCourses,
  isAuthorAdminUser,
  isSuperAdminView,
  hideAssignAdminColumn,
  courseSubTab,
  setCourseSubTab,
  assignedCourses,
  myPersonalCourses,
  courses,
  handleEditCourse,
  handleViewCourseDetails,
  handleAssignButtonClick,
  handleDeleteCourse
}) => {
  const baseCourses = Array.isArray(courses) ? courses : [];
  const assignedCourseList = assignedCourses?.length > 0 ? assignedCourses : baseCourses;
  const myCoursesList = myPersonalCourses?.length > 0 ? myPersonalCourses : filterItemsCreatedByUser(baseCourses, ['is_my_course', 'isMyCourse']);
  const activeCourseData = resolveRoleFilteredDataset({
    isAuthorAdminUser,
    subTab: courseSubTab,
    personalKey: 'my_courses',
    personalList: myCoursesList,
    assignedList: assignedCourseList,
    defaultList: baseCourses
  });

  const validCourseData = activeCourseData.filter(
    (c) => c && typeof c === 'object' && Object.keys(c).length > 0 && (c.id || c.title || c.course_title || c.name)
  );

  let emptyMessage = 'No data available';
  if (isAuthorAdminUser) {
    emptyMessage = courseSubTab === 'my_courses' ? 'No personal courses found' : 'No assigned courses found';
  }

  const headers = hideAssignAdminColumn
    ? ['Banner', 'Course Title', 'Instructor', 'Category', 'Chapters', 'Lessons', 'Actions']
    : ['Banner', 'Course Title', 'Instructor', 'Category', 'Chapters', 'Lessons', 'ASSIGN AUTHOR', 'Actions'];

  return (
    <div className="animate-fade-in glass-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <h2 style={{ fontSize: '20px', margin: 0 }}>All Courses</h2>
        {isAuthorAdminUser && (
          <SubTabFilterButtons
            subTab={courseSubTab}
            setSubTab={setCourseSubTab}
            firstKey="assigned"
            firstLabel={`Assigned Courses (${assignedCourseList.length})`}
            firstIcon="fa-solid fa-list-check"
            secondKey="my_courses"
            secondLabel={`My Courses (${myCoursesList.length})`}
            secondIcon="fa-solid fa-graduation-cap"
          />
        )}
      </div>

      <div className="table-container">
        <PaginatedTable
          headers={headers}
          data={validCourseData}
          loading={loadingCourses}
          emptyMessage={emptyMessage}
          renderRow={(course, index) => (
            <CourseTableRow
              key={course.id || course.course_title || course.title || index}
              course={course}
              index={index}
              t={t}
              isSuperAdminView={isSuperAdminView}
              hideAssignAdminColumn={hideAssignAdminColumn}
              handleEditCourse={handleEditCourse}
              handleViewCourseDetails={handleViewCourseDetails}
              handleAssignButtonClick={handleAssignButtonClick}
              handleDeleteCourse={handleDeleteCourse}
            />
          )}
        />
      </div>
    </div>
  );
};

const formatWatchTime = (seconds) => {
  if (!seconds) return '0s';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0) {
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m `;
  }
  return `${secs}s`;
};

const formatPosition = (seconds) => {
  if (!seconds) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const resolveWatchLogsList = (stats, userAnalytics) => {
  if (Array.isArray(stats)) {
    return stats.map((item) => item.json || item);
  }
  if (stats && typeof stats === 'object' && stats.watchHistoryDetails) {
    return stats.watchHistoryDetails;
  }
  if (Array.isArray(userAnalytics)) {
    return userAnalytics.map((item) => item.json || item);
  }
  if (userAnalytics && typeof userAnalytics === 'object' && (userAnalytics.id || userAnalytics.videoId || userAnalytics.user_id || userAnalytics.json)) {
    return [userAnalytics.json || userAnalytics];
  }
  return [];
};

const resolveLogWatchTime = (item) => {
  if (item.watch_duration_sec !== undefined) {
    return formatWatchTime(Number.parseInt(item.watch_duration_sec, 10));
  }
  if (typeof item.watchTime === 'string' && item.watchTime.includes(':')) {
    return item.watchTime;
  }
  return formatWatchTime(item.watchTime || item.watchtime || 0);
};

const derivePlaybackLogMeta = (item) => {
  const completed = item.status === true || String(item.status).toLowerCase() === 'true' || item.completed === 'Yes';
  const completionPct = Number.parseFloat(item.completion_percentage || item.completionPercentage || 0);
  return {
    completed,
    completionPct,
    progressColor: completionPct >= 90 ? '#10b981' : 'var(--accent-primary)',
    displayWatchTime: resolveLogWatchTime(item),
    pausedVal: item.total_pause_count ?? item.pausedCount ?? 0,
    forwardedVal: item.total_seek_forward ?? item.forwardedCount ?? 0,
    backwardVal: item.total_seek_backward ?? item.backwardCount ?? 0,
    lastPosDisplay: completed ? '100%' : (item.last_position_sec || formatPosition(item.lastPosition || 0)),
    badgeColor: completed ? '#10b981' : '#f59e0b',
    badgeBg: completed ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
    userNameDisplay: pickFirstText(item, ['user_name', 'userName'], `User ${pickFirstText(item, ['user_id', 'userId'])}`),
    userEmailDisplay: pickFirstText(item, ['user_email', 'userEmail']),
    categoryDisplay: pickFirstText(item, ['category_name', 'videoCategory'], 'Uncategorized'),
    titleDisplay: pickFirstText(item, ['title', 'videoTitle'], 'Untitled Video')
  };
};

export const PlaybackLogRow = ({ item, idx }) => {
  const {
    completed,
    completionPct,
    progressColor,
    displayWatchTime,
    pausedVal,
    forwardedVal,
    backwardVal,
    lastPosDisplay,
    badgeColor,
    badgeBg,
    userNameDisplay,
    userEmailDisplay,
    categoryDisplay,
    titleDisplay
  } = derivePlaybackLogMeta(item);

  return (
    <tr key={item.id || idx}>
      <td style={{ fontWeight: 600 }}>
        <div>{userNameDisplay}</div>
        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 400 }}>{userEmailDisplay}</div>
      </td>
      <td>
        <span className="category-tag" style={{ fontSize: '12px' }}>
          {categoryDisplay}
        </span>
      </td>
      <td style={{ maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {titleDisplay}
      </td>
      <td style={{ textAlign: 'center', fontWeight: 600 }}>{item.views || 0}</td>
      <td style={{ textAlign: 'center' }}>
        <span style={{ padding: '4px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 600, background: badgeBg, color: badgeColor }}>
          {completed ? 'Completed' : 'Partially Completed'}
        </span>
      </td>
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ flex: 1, height: '6px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden', minWidth: '60px' }}>
            <div style={{ width: `${completionPct}%`, height: '100%', background: progressColor, borderRadius: '3px' }} />
          </div>
          <span style={{ fontSize: '12px', fontWeight: 600 }}>{completionPct}%</span>
        </div>
      </td>
      <td style={{ fontWeight: 500 }}>{displayWatchTime}</td>
      <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)' }}>{pausedVal}</td>
      <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)' }}>{forwardedVal}</td>
      <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)' }}>{backwardVal}</td>
      <td style={{ textAlign: 'center', fontWeight: 600, fontFamily: 'monospace' }}>
        {lastPosDisplay}
      </td>
    </tr>
  );
};
