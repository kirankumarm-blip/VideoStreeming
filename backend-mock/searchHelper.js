/**
 * Server-side catalog search helper for courses, videos, resources, and categories.
 * Returns only matching records with projected display fields and pagination metadata.
 */

function expandSearchVariants(rawQuery) {
  const normalized = String(rawQuery || '').trim().toLowerCase();
  if (!normalized) return [];

  const variants = new Set([normalized]);
  if (normalized.includes('couse')) variants.add(normalized.replaceAll('couse', 'course'));
  if (normalized.includes('course')) variants.add(normalized.replaceAll('course', 'couse'));
  if (normalized.includes('webcast')) variants.add(normalized.replaceAll('webcast', 'class'));
  if (normalized.includes('class')) variants.add(normalized.replaceAll('class', 'webcast'));
  if (normalized.includes('streeming')) variants.add(normalized.replaceAll('streeming', 'streaming'));
  if (normalized.includes('streaming')) variants.add(normalized.replaceAll('streaming', 'streeming'));
  return Array.from(variants);
}

function scoreFieldMatch(text, variants, weight) {
  if (!text) return 0;
  const lower = String(text).toLowerCase();
  let best = 0;
  for (const variant of variants) {
    if (lower === variant) {
      best = Math.max(best, weight * 3);
    } else if (lower.startsWith(variant)) {
      best = Math.max(best, weight * 2);
    } else if (lower.includes(variant)) {
      best = Math.max(best, weight);
    }
  }
  return best;
}

function scoreItem(variants, fields) {
  let score = 0;
  for (const { value, weight } of fields) {
    const text = Array.isArray(value) ? value.join(' ') : value;
    score += scoreFieldMatch(text, variants, weight);
  }
  return score;
}

function projectCourse(course) {
  const firstLesson =
    (Array.isArray(course.chapters) && course.chapters[0]?.lessons?.[0]) ||
    (Array.isArray(course.videos) && course.videos[0]) ||
    null;

  return {
    id: course.id || course.course_id,
    title: course.title || course.name || '',
    name: course.name || course.title || '',
    thumbnail: course.thumbnail || course.thumbnailUrl || '',
    instructor: course.instructor || '',
    total_lessons: course.total_lessons,
    category: course.category || '',
    first_video_id: (firstLesson && (firstLesson.id || firstLesson.video_id)) || course.first_video_id || course.id
  };
}

function projectVideo(video) {
  return {
    id: video.id || video.video_id,
    title: video.title || video.video_title || video.name || '',
    video_title: video.video_title || video.title || '',
    thumbnail: video.thumbnail || video.thumbnailUrl || '',
    category: video.category || '',
    duration: video.duration || '',
    instructor: video.instructor || '',
    videoUrl: video.videoUrl || video.video_url || '',
    video_url: video.video_url || video.videoUrl || ''
  };
}

function projectCategory(cat) {
  if (typeof cat === 'string') {
    return { id: cat, name: cat };
  }
  return {
    id: cat.id || cat.category_id || cat.name || cat.title,
    name: cat.name || cat.title || cat.category_name || ''
  };
}

function executeCatalogSearch(db, options = {}) {
  const rawQuery = options.q ?? options.query ?? options.keyword ?? '';
  const variants = expandSearchVariants(rawQuery);
  const parsedLimit = parseInt(options.limit, 10);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 25) : 5;
  const parsedPage = parseInt(options.page, 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  if (variants.length === 0) {
    return {
      courses: [],
      videos: [],
      resources: [],
      categories: [],
      total: 0,
      counts: { courses: 0, videos: 0, resources: 0, categories: 0 },
      page,
      limit,
      hasMore: false
    };
  }

  const offset = (page - 1) * limit;

  // 1. Search & score Courses
  const allMatchedCourses = (db?.courses || [])
    .map((course) => {
      const c = course?.json || course;
      if (!c) return null;
      const score = scoreItem(variants, [
        { value: c.title || c.name, weight: 10 },
        { value: c.category, weight: 5 },
        { value: c.tags, weight: 4 },
        { value: c.instructor, weight: 4 },
        { value: c.description, weight: 2 }
      ]);
      return score > 0 ? { item: projectCourse(c), score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);

  // 2. Search & score Videos / Lessons
  const allMatchedVideos = (db?.videos || [])
    .map((video) => {
      const v = video?.json || video;
      if (!v) return null;
      const score = scoreItem(variants, [
        { value: v.title || v.video_title || v.name, weight: 10 },
        { value: v.category, weight: 5 },
        { value: v.tags, weight: 4 },
        { value: v.instructor, weight: 4 },
        { value: v.description, weight: 2 }
      ]);
      return score > 0 ? { item: projectVideo(v), score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);

  // 3. Search Resources / Documents attached to videos
  const allMatchedResources = [];
  (db?.videos || []).forEach((video) => {
    const v = video?.json || video;
    const files = v?.files || v?.resources || v?.attachments || [];
    if (!Array.isArray(files)) return;
    files.forEach((f) => {
      const fileName = f.file_name || f.fileName || f.name || f.title || '';
      const fileType = f.file_type || f.type || 'PDF';
      const score = scoreItem(variants, [
        { value: fileName, weight: 10 },
        { value: fileType, weight: 4 }
      ]);
      if (score > 0) {
        allMatchedResources.push({
          score,
          item: {
            id: f.id || `${v.id}_res_${fileName}`,
            fileName: fileName || 'Resource Document',
            fileType,
            fileUrl: f.file_url || f.url || '',
            videoId: v.id,
            videoTitle: v.title || v.video_title || ''
          }
        });
      }
    });
  });
  const sortedResources = allMatchedResources
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);

  // 4. Search Categories
  const allMatchedCategories = (db?.categories || [])
    .map((cat) => {
      const c = cat?.json || cat;
      if (!c) return null;
      const name = typeof c === 'object' ? (c.name || c.title || c.category_name || '') : String(c);
      const subNames =
        typeof c === 'object' && c.sub_categories
          ? Array.isArray(c.sub_categories)
            ? c.sub_categories.map((s) => (typeof s === 'object' ? s.name : s)).join(' ')
            : String(c.sub_categories)
          : '';
      const score = scoreItem(variants, [
        { value: name, weight: 10 },
        { value: subNames, weight: 5 }
      ]);
      return score > 0 ? { item: projectCategory(c), score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);

  const courses = allMatchedCourses.slice(offset, offset + limit);
  const videos = allMatchedVideos.slice(offset, offset + limit);
  const resources = sortedResources.slice(offset, offset + limit);
  const categories = allMatchedCategories.slice(offset, offset + limit);

  const total =
    allMatchedCourses.length +
    allMatchedVideos.length +
    sortedResources.length +
    allMatchedCategories.length;

  const hasMore =
    offset + limit <
    Math.max(
      allMatchedCourses.length,
      allMatchedVideos.length,
      sortedResources.length,
      allMatchedCategories.length
    );

  return {
    courses,
    videos,
    resources,
    categories,
    total,
    counts: {
      courses: allMatchedCourses.length,
      videos: allMatchedVideos.length,
      resources: sortedResources.length,
      categories: allMatchedCategories.length
    },
    page,
    limit,
    hasMore
  };
}

module.exports = {
  executeCatalogSearch,
  expandSearchVariants
};
