import React from 'react';
import { getAssetUrl } from '../../utils/assetUrl';
import { highlightMatch } from './navigationHelpers';

const POPULAR_SEARCH_TAGS = ['React', 'AI & Machine Learning', 'Quantum Physics', 'Data Science', 'Technology', 'Science'];

const SEARCH_ROW_BTN_STYLE = {
  width: '100%',
  background: 'none',
  border: 'none',
  textAlign: 'left',
  font: 'inherit'
};

const RECENT_ITEM_BTN_STYLE = {
  flex: 1,
  background: 'none',
  border: 'none',
  color: 'inherit',
  font: 'inherit',
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  cursor: 'pointer',
  textAlign: 'left',
  padding: 0
};

const RecentSearchesBody = ({
  recentSearches,
  clearAllRecentSearches,
  setSearchQuery,
  handleExecuteSearch,
  removeRecentSearch,
  t
}) => (
  <div className="search-recent-panel">
    {recentSearches.length > 0 && (
      <div style={{ marginBottom: '14px' }}>
        <div className="search-category-header">
          <span>🕒 {t('nav.recentSearches') || 'Recent Searches'}</span>
          <button type="button" className="search-clear-all-btn" onClick={clearAllRecentSearches}>
            {t('nav.clearSearch') || 'Clear'}
          </button>
        </div>
        <div className="search-recent-list">
          {recentSearches.map((term) => (
            <div key={term} className="search-recent-item">
              <button
                type="button"
                style={RECENT_ITEM_BTN_STYLE}
                onClick={() => {
                  setSearchQuery(term);
                  handleExecuteSearch(term);
                }}
              >
                <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>🕒</span>
                <span>{term}</span>
              </button>
              <button
                type="button"
                className="search-recent-remove"
                onClick={(e) => removeRecentSearch(e, term)}
                title="Remove"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </div>
    )}

    <div>
      <div className="search-category-header">
        <span>🔥 {t('nav.popularTopics') || 'Popular Topics'}</span>
      </div>
      <div className="search-categories-tags">
        {POPULAR_SEARCH_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            className="search-cat-tag-btn"
            onClick={() => {
              setSearchQuery(tag);
              handleExecuteSearch(tag);
            }}
          >
            {tag}
          </button>
        ))}
      </div>
    </div>
  </div>
);

const SearchResultsGroups = ({
  searchResults,
  searchQuery,
  isSearching,
  setSearchPage,
  refreshSearch,
  handleSelectCourse,
  handleSelectVideo,
  handleSelectResource,
  handleSelectCategory,
  handleExecuteSearch,
  t
}) => (
  <>
    {searchResults.courses.length > 0 && (
      <div className="search-results-group">
        <div className="search-category-header">
          <span>🎓 {t('nav.searchCourses') || 'Courses'}</span>
          <span className="search-count-badge">{searchResults.courses.length}</span>
        </div>
        {searchResults.courses.map((course) => (
          <button
            type="button"
            key={course.id || course.title}
            className="search-result-row"
            style={SEARCH_ROW_BTN_STYLE}
            onClick={() => handleSelectCourse(course)}
          >
            <img
              src={getAssetUrl(course.thumbnail, 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=100')}
              alt={course.title}
              width={62}
              height={38}
              loading="lazy"
              decoding="async"
              className="search-result-thumb"
              style={{ aspectRatio: '16 / 9' }}
            />
            <div className="search-result-info">
              <div className="search-result-title">{highlightMatch(course.title || course.name, searchQuery)}</div>
              <div className="search-result-meta">
                {course.instructor && <span>👨‍🏫 {course.instructor}</span>}
                {course.total_lessons && <span>• {course.total_lessons} lessons</span>}
                {course.category && <span>• {course.category}</span>}
              </div>
            </div>
          </button>
        ))}
      </div>
    )}

    {searchResults.videos.length > 0 && (
      <div className="search-results-group">
        <div className="search-category-header">
          <span>🎬 {t('nav.searchVideos') || 'Videos & Lessons'}</span>
          <span className="search-count-badge">{searchResults.videos.length}</span>
        </div>
        {searchResults.videos.map((video) => (
          <button
            type="button"
            key={video.id || video.title}
            className="search-result-row"
            style={SEARCH_ROW_BTN_STYLE}
            onClick={() => handleSelectVideo(video)}
          >
            <img
              src={getAssetUrl(video.thumbnail, 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=100')}
              alt={video.title}
              width={62}
              height={38}
              loading="lazy"
              decoding="async"
              className="search-result-thumb"
              style={{ aspectRatio: '16 / 9' }}
            />
            <div className="search-result-info">
              <div className="search-result-title">{highlightMatch(video.title || video.video_title, searchQuery)}</div>
              <div className="search-result-meta">
                {video.category && <span>🏷️ {video.category}</span>}
                {video.duration && <span>• ⏱️ {video.duration}</span>}
              </div>
            </div>
          </button>
        ))}
      </div>
    )}

    {searchResults.resources.length > 0 && (
      <div className="search-results-group">
        <div className="search-category-header">
          <span>📄 {t('nav.searchResources') || 'Resources & Documents'}</span>
          <span className="search-count-badge">{searchResults.resources.length}</span>
        </div>
        {searchResults.resources.map((res) => (
          <button
            type="button"
            key={res.id || res.fileName}
            className="search-result-row"
            style={SEARCH_ROW_BTN_STYLE}
            onClick={() => handleSelectResource(res)}
          >
            <div className="search-result-doc-icon">📄</div>
            <div className="search-result-info">
              <div className="search-result-title">{highlightMatch(res.fileName, searchQuery)}</div>
              <div className="search-result-meta">
                <span>{res.fileType.toUpperCase()}</span>
                {res.videoTitle && <span>• From: {res.videoTitle}</span>}
              </div>
            </div>
          </button>
        ))}
      </div>
    )}

    {searchResults.categories.length > 0 && (
      <div className="search-results-group">
        <div className="search-category-header">
          <span>🏷️ {t('nav.searchCategories') || 'Categories & Topics'}</span>
          <span className="search-count-badge">{searchResults.categories.length}</span>
        </div>
        <div className="search-categories-tags">
          {searchResults.categories.map((cat) => {
            const catName = typeof cat === 'object' ? (cat.name || cat.title) : cat;
            const catKey = typeof cat === 'object' ? (cat.id || cat.name || cat.title) : String(cat);
            return (
              <button
                key={catKey}
                type="button"
                className="search-cat-tag-btn"
                onClick={() => handleSelectCategory(cat)}
              >
                🏷️ {highlightMatch(catName, searchQuery)}
              </button>
            );
          })}
        </div>
      </div>
    )}

    <div className="search-footer-action" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
      {searchResults.hasMore && (
        <button
          type="button"
          className="search-cat-tag-btn"
          disabled={isSearching}
          onClick={() => setSearchPage((p) => p + 1)}
        >
          {isSearching ? 'Loading...' : (t('nav.loadMore') || 'Load more')}
        </button>
      )}
      <button
        type="button"
        className="search-cat-tag-btn"
        aria-label="Refresh search results"
        disabled={isSearching}
        onClick={refreshSearch}
      >
        ↻ Refresh
      </button>
      <button
        type="button"
        className="search-view-all-btn"
        onClick={() => handleExecuteSearch()}
      >
        {t('nav.viewAllResults') || 'View all results for'} &quot;{searchQuery}&quot; ➔
      </button>
    </div>
  </>
);

const NavigationSearchDropdown = ({
  searchQuery,
  isSearching,
  searchError,
  searchResults,
  recentSearches,
  refreshSearch,
  setSearchPage,
  setSearchQuery,
  clearAllRecentSearches,
  removeRecentSearch,
  handleExecuteSearch,
  handleSelectCourse,
  handleSelectVideo,
  handleSelectResource,
  handleSelectCategory,
  t
}) => {
  const renderDropdownContent = () => {
    if (!searchQuery.trim()) {
      return (
        <RecentSearchesBody
          recentSearches={recentSearches}
          clearAllRecentSearches={clearAllRecentSearches}
          setSearchQuery={setSearchQuery}
          handleExecuteSearch={handleExecuteSearch}
          removeRecentSearch={removeRecentSearch}
          t={t}
        />
      );
    }

    if (isSearching && searchResults.total === 0) {
      return (
        <output className="search-no-results" data-testid="search-loading" style={{ display: 'block' }}>
          <span style={{ display: 'block', fontWeight: 600, color: 'var(--text-primary)' }}>
            {t('nav.searching') || 'Searching...'}
          </span>
        </output>
      );
    }

    if (searchError) {
      return (
        <div className="search-no-results" role="alert" data-testid="search-error">
          <div style={{ fontWeight: 600, color: '#ef4444', marginBottom: '8px' }}>
            {searchError}
          </div>
          <button type="button" className="search-cat-tag-btn" onClick={refreshSearch}>
            {t('nav.retrySearch') || 'Retry'}
          </button>
        </div>
      );
    }

    if (searchResults.total > 0) {
      return (
        <SearchResultsGroups
          searchResults={searchResults}
          searchQuery={searchQuery}
          isSearching={isSearching}
          setSearchPage={setSearchPage}
          refreshSearch={refreshSearch}
          handleSelectCourse={handleSelectCourse}
          handleSelectVideo={handleSelectVideo}
          handleSelectResource={handleSelectResource}
          handleSelectCategory={handleSelectCategory}
          handleExecuteSearch={handleExecuteSearch}
          t={t}
        />
      );
    }

    return (
      <div className="search-no-results">
        <div style={{ fontSize: '24px', marginBottom: '8px' }}>🔍</div>
        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
          {t('nav.noSearchResults') || 'No results found for'} &quot;{searchQuery}&quot;
        </div>
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
          Try checking your spelling or searching for a different keyword
        </div>
      </div>
    );
  };

  return (
    <div className="header-search-dropdown glass-card animate-fade-in">
      {renderDropdownContent()}
    </div>
  );
};

export default NavigationSearchDropdown;
