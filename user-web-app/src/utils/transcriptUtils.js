export const SUPPORTED_SUBTITLE_LANGUAGES = [
  { id: 'en', code: 'en', name: 'English', label: 'English', default: true },
  { id: 'hi', code: 'hi', name: 'Hindi', label: 'Hindi', default: false },
  { id: 'kn', code: 'kn', name: 'Kannada', label: 'Kannada', default: false },
  { id: 'te', code: 'te', name: 'Telugu', label: 'Telugu', default: false }
];

// Lightweight WebVTT Parser
export const parseWebVTT = (vttText) => {
  if (!vttText || typeof vttText !== 'string') return [];
  const lines = vttText.split(/\r?\n/);
  const cues = [];
  let currentCue = null;
  const timeRegex = /(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})/;

  const parseTime = (h, m, s, ms) => {
    const hours = parseInt(h || '0', 10);
    const minutes = parseInt(m, 10);
    const seconds = parseInt(s, 10);
    const millis = parseInt(ms, 10);
    return hours * 3600 + minutes * 60 + seconds + millis / 1000;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('WEBVTT') || line.startsWith('NOTE')) continue;

    const match = line.match(timeRegex);
    if (match) {
      if (currentCue && currentCue.text) cues.push(currentCue);
      const start = parseTime(match[1], match[2], match[3], match[4]);
      const end = parseTime(match[5], match[6], match[7], match[8]);
      currentCue = {
        id: cues.length + 1,
        start: Math.round(start * 100) / 100,
        end: Math.round(end * 100) / 100,
        speaker: 'Instructor',
        text: ''
      };
    } else if (currentCue) {
      if (currentCue.text) currentCue.text += ' ';
      currentCue.text += line;
    }
  }
  if (currentCue && currentCue.text) cues.push(currentCue);
  return cues;
};

// Normalize and extract multilingual subtitle URLs & transcript cues strictly from API video object
export const extractVideoMultilingualData = (videoObj) => {
  const result = {
    subtitles: {},
    transcripts: {},
    availableLanguages: []
  };

  if (!videoObj) return result;

  if (Array.isArray(videoObj.subtitles)) {
    videoObj.subtitles.forEach(s => {
      const code = (s.language_code || s.srclang || s.lang || s.code || '').toLowerCase();
      const url = s.subtitle_url || s.src || s.url || '';
      if (code && url) {
        result.subtitles[code] = url;
      }
    });
  } else if (videoObj.subtitles && typeof videoObj.subtitles === 'object') {
    Object.entries(videoObj.subtitles).forEach(([k, v]) => {
      if (typeof v === 'string' && v) {
        result.subtitles[k.toLowerCase()] = v;
      } else if (v && typeof v === 'object') {
        const url = v.subtitle_url || v.src || v.url;
        if (url) result.subtitles[k.toLowerCase()] = url;
      }
    });
  }

  const tracks = videoObj.subtitleTracks || videoObj.subtitle_tracks;
  if (Array.isArray(tracks)) {
    tracks.forEach(t => {
      const code = (t.srclang || t.language_code || t.lang || t.code || '').toLowerCase();
      const url = t.src || t.subtitle_url || t.url || '';
      if (code && url && !result.subtitles[code]) {
        result.subtitles[code] = url;
      }
    });
  }

  const normalizeCue = (c, idx) => {
    const rawStart = c.start ?? c.start_time ?? c.startTime ?? idx * 3;
    const rawEnd = c.end ?? c.end_time ?? c.endTime ?? (rawStart + 3);
    return {
      id: c.id ?? idx + 1,
      start: typeof rawStart === 'number' ? rawStart : parseFloat(rawStart) || 0,
      end: typeof rawEnd === 'number' ? rawEnd : parseFloat(rawEnd) || (rawStart + 3),
      speaker: c.speaker || 'Instructor',
      text: String(c.text ?? c.content ?? c.dialogue ?? '').trim()
    };
  };

  if (videoObj.transcripts && typeof videoObj.transcripts === 'object' && !Array.isArray(videoObj.transcripts)) {
    Object.entries(videoObj.transcripts).forEach(([k, v]) => {
      const code = k.toLowerCase();
      let list = [];
      if (Array.isArray(v)) {
        list = v.map(normalizeCue);
      } else if (v && Array.isArray(v.segments)) {
        list = v.segments.map(normalizeCue);
      } else if (v && Array.isArray(v.transcript)) {
        list = v.transcript.map(normalizeCue);
      }
      if (list.length > 0) {
        result.transcripts[code] = list;
      }
    });
  }

  const rawTranscriptArray = Array.isArray(videoObj.transcripts) ? videoObj.transcripts : (Array.isArray(videoObj.transcript) ? videoObj.transcript : null);
  if (rawTranscriptArray && rawTranscriptArray.length > 0) {
    const firstItem = rawTranscriptArray[0];
    if (firstItem && (firstItem.language_code || firstItem.language || firstItem.lang)) {
      rawTranscriptArray.forEach(item => {
        const code = (item.language_code || item.language || item.lang || '').toLowerCase();
        let list = [];
        if (item.transcript && Array.isArray(item.transcript.segments)) {
          list = item.transcript.segments.map(normalizeCue);
        } else if (Array.isArray(item.transcript)) {
          list = item.transcript.map(normalizeCue);
        } else if (Array.isArray(item.segments)) {
          list = item.segments.map(normalizeCue);
        } else if (Array.isArray(item.cues)) {
          list = item.cues.map(normalizeCue);
        }
        if (code && list.length > 0) {
          result.transcripts[code] = list;
        }
      });
    } else if (firstItem && (firstItem.start !== undefined || firstItem.text !== undefined || firstItem.end !== undefined)) {
      result.transcripts['en'] = rawTranscriptArray.map(normalizeCue);
    }
  }

  if (!result.transcripts['en'] && videoObj.transcript && typeof videoObj.transcript === 'object' && !Array.isArray(videoObj.transcript)) {
    if (Array.isArray(videoObj.transcript.segments)) {
      result.transcripts['en'] = videoObj.transcript.segments.map(normalizeCue);
    }
  }

  SUPPORTED_SUBTITLE_LANGUAGES.forEach(lang => {
    const hasTranscript = Array.isArray(result.transcripts[lang.code]) && result.transcripts[lang.code].length > 0;
    const hasSubtitleUrl = Boolean(result.subtitles[lang.code]);
    if (hasTranscript || hasSubtitleUrl) {
      result.availableLanguages.push({
        ...lang,
        hasTranscript,
        hasSubtitleUrl,
        subtitleUrl: result.subtitles[lang.code] || null
      });
    }
  });

  return result;
};

/**
 * Resolves transcript cues exclusively from server-provided transcripts or parsed WebVTT subtitles.
 * Never generates synthetic narration or placeholder timestamps when transcripts are absent.
 */
export const resolveTranscriptCues = (multilingualData, fetchedVttTranscripts = {}, subtitleLang = 'en') => {
  if (multilingualData?.transcripts?.[subtitleLang] && multilingualData.transcripts[subtitleLang].length > 0) {
    return multilingualData.transcripts[subtitleLang];
  }
  if (fetchedVttTranscripts?.[subtitleLang] && fetchedVttTranscripts[subtitleLang].length > 0) {
    return fetchedVttTranscripts[subtitleLang];
  }
  return [];
};
