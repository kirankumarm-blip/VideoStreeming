const test = require('node:test');
const assert = require('node:assert/strict');
const { executeCatalogSearch, expandSearchVariants } = require('./searchHelper');

test('expandSearchVariants expands known domain typos and synonyms while ignoring empty queries', () => {
  assert.deepEqual(expandSearchVariants(''), []);
  assert.deepEqual(expandSearchVariants('   '), []);

  const courseVariants = expandSearchVariants('couse');
  assert.ok(courseVariants.includes('couse'));
  assert.ok(courseVariants.includes('course'));

  const classVariants = expandSearchVariants('live class');
  assert.ok(classVariants.includes('live class'));
  assert.ok(classVariants.includes('live webcast'));
});

test('executeCatalogSearch returns empty result structure for blank query', () => {
  const result = executeCatalogSearch({ courses: [], videos: [], categories: [] }, { q: '   ' });
  assert.deepEqual(result, {
    courses: [],
    videos: [],
    resources: [],
    categories: [],
    total: 0,
    counts: { courses: 0, videos: 0, resources: 0, categories: 0 },
    page: 1,
    limit: 5,
    hasMore: false
  });
});

test('executeCatalogSearch ranks title matches higher and clamps limit to 25', () => {
  const sampleDb = {
    courses: [
      { id: 'c1', title: 'Intro Course', description: 'Covers React basics', category: 'Frontend', instructor: 'Ada' },
      { id: 'c2', title: 'React Mastery', description: 'Hooks and state', category: 'Frontend', instructor: 'Grace' }
    ],
    videos: [
      {
        id: 'v1',
        title: 'React State Lesson',
        category: 'Web',
        files: [{ id: 'f1', file_name: 'react-notes.pdf', file_type: 'PDF', file_url: '/uploads/react.pdf' }]
      }
    ],
    categories: [
      { id: 'cat1', name: 'React Ecosystem', sub_categories: [{ name: 'Hooks' }] }
    ]
  };

  const result = executeCatalogSearch(sampleDb, { q: 'React', limit: '999', page: '1' });
  assert.equal(result.limit, 25);
  assert.equal(result.courses.length, 2);
  assert.equal(result.courses[0].id, 'c2');
  assert.equal(result.videos.length, 1);
  assert.equal(result.resources.length, 1);
  assert.equal(result.categories.length, 1);
  assert.equal(result.total, 5);
  assert.equal(result.hasMore, false);
});

test('executeCatalogSearch supports pagination across result slices', () => {
  const manyVideos = Array.from({ length: 6 }, (_, index) => ({
    id: `v-${index + 1}`,
    title: `Node Security Part ${index + 1}`,
    category: 'Security'
  }));

  const page1 = executeCatalogSearch({ videos: manyVideos }, { q: 'Node Security', limit: 2, page: 1 });
  const page2 = executeCatalogSearch({ videos: manyVideos }, { q: 'Node Security', limit: 2, page: 2 });

  assert.equal(page1.videos.length, 2);
  assert.equal(page1.hasMore, true);
  assert.equal(page1.counts.videos, 6);
  assert.equal(page2.videos.length, 2);
  assert.equal(page2.page, 2);
  assert.notEqual(page1.videos[0].id, page2.videos[0].id);
});
