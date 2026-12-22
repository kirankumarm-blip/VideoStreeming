import { api } from '../../services/api';
import { encryptUrl } from '../../utils/crypto';
import logger from '../../utils/logger';
import {
  extractVal,
  findMatchingOption,
  isImageFile,
  isMp4File,
  resolveSourceMeta
} from './adminHelpers';

export const uploadFileInChunks = async (file, { contentTypeFallback = '', duration = null, onProgress } = {}) => {
  const CHUNK_SIZE = 5 * 1024 * 1024;
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
  const mimeType = file.type || contentTypeFallback;
  const initRes = await api.videos.initiateChunkUpload(file.name, file.size, mimeType);
  const uploadId = initRes.uploadId;

  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    const start = chunkIndex * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, file.size);
    const chunkBlob = file.slice(start, end);

    const chunkFormData = new FormData();
    chunkFormData.append('uploadId', uploadId);
    chunkFormData.append('chunkIndex', chunkIndex);
    chunkFormData.append('chunk', chunkBlob, file.name);

    if (onProgress) {
      const percent = Math.round((chunkIndex / totalChunks) * 100);
      onProgress(percent, chunkIndex, totalChunks);
    }

    await api.videos.uploadChunk(chunkFormData, uploadId, chunkIndex);
  }

  return api.videos.completeChunkUpload(uploadId, file.name, totalChunks, duration ?? undefined);
};

export const resolveVideoEditFormSetup = (videoObj, { categories, selectedAdminId }) => {
  const catRawId = extractVal(videoObj.category_id || videoObj.cat_id || videoObj.category || videoObj.category_name);
  const subCatRaw = extractVal(
    videoObj.subcategory_id ||
    videoObj.sub_category_id ||
    videoObj.sub_category ||
    videoObj.subcategory ||
    videoObj.subCategory ||
    videoObj.subcategory_name ||
    videoObj.sub_category_name ||
    videoObj.subcategoryId ||
    videoObj.subCategoryId
  );
  const langVal = extractVal(videoObj.language_id || videoObj.languageId || videoObj.language || videoObj.language_name);
  const visVal = extractVal(videoObj.visibility_id || videoObj.visibility || videoObj.visibility_name);
  const planRaw = extractVal(videoObj.plan_id || videoObj.planId || videoObj.plan || videoObj.plan_name);
  const clientVal = extractVal(videoObj.client_id || videoObj.clientId || videoObj.assigned_admin || videoObj.admin_id || videoObj.adminId) || null;
  const admVal = String(clientVal || selectedAdminId || '');
  const hasClient = Boolean(clientVal && clientVal !== '0');

  const { uploadForClient, videoSource } = resolveSourceMeta(videoObj, hasClient);
  const foundCatInitial = findMatchingOption(categories, catRawId, ['id'], ['name', 'category', 'title']);
  const initialCatId = foundCatInitial ? String(foundCatInitial.id) : String(catRawId || '');

  return {
    catRawId,
    subCatRaw,
    langVal,
    visVal,
    planRaw,
    clientVal,
    effectiveUploadForClient: uploadForClient,
    resolvedVideoSource: videoSource,
    formState: {
      title: videoObj.title || videoObj.video_title || '',
      description: videoObj.description || videoObj.desc || '',
      category: initialCatId,
      subCategory: String(subCatRaw || ''),
      tags: videoObj.tags || '',
      visibility: visVal,
      planId: planRaw,
      languageId: langVal,
      adminId: admVal,
      uploadForClient,
      videoSource
    }
  };
};

const validateMediaFilesForUpload = ({ editingVideo, videoFile, thumbnailFile, thumbPreviewUrl }) => {
  if (!editingVideo && !videoFile) return 'Please select a video file to upload';
  if (videoFile && videoFile.size === 0) return 'The selected video file is empty (0 bytes). Please select a valid video file.';
  if (videoFile && !isMp4File(videoFile)) return 'Unsupported file format. Please select an MP4 video file (.mp4).';
  if (!editingVideo && !thumbnailFile && !thumbPreviewUrl) return 'Thumbnail Image is required';
  if (thumbnailFile && thumbnailFile.size === 0) return 'The selected thumbnail file is empty (0 bytes). Please select a valid image file.';
  if (thumbnailFile && !isImageFile(thumbnailFile)) return 'Unsupported file format. Please select an image file (JPG, PNG, WebP).';
  return null;
};

export const validateVideoUploadInput = ({
  uploadForm,
  editingVideo,
  videoFile,
  thumbnailFile,
  thumbPreviewUrl,
  isSuperAdmin,
  isPrivate
}) => {
  if (!uploadForm.title?.trim()) return 'Please fill out video title';
  if (isSuperAdmin && isPrivate) {
    const adminStr = String(uploadForm.adminId || '').trim();
    if (!adminStr || adminStr === '0') return 'Please select client';
  }
  if (!uploadForm.category) return 'Please select a Category';
  if (!uploadForm.subCategory) return 'Please select a Sub Category. Sub Category is required.';
  return validateMediaFilesForUpload({ editingVideo, videoFile, thumbnailFile, thumbPreviewUrl });
};

const resolveSubCategoryIdForVideo = (rawSubCategory, subCategories) => {
  const trimmed = String(rawSubCategory || '').trim();
  if (subCategories.length === 0) return trimmed;
  const targetSubLower = trimmed.toLowerCase();
  const foundSub = subCategories.find((s) => {
    const sId = String(s.id || s.subcategory_id || s.sub_category_id || '').trim().toLowerCase();
    const sName = String(s.name || s.subcategory || s.subcategory_name || s.title || '').trim().toLowerCase();
    return sId === targetSubLower || sName === targetSubLower || (sName && targetSubLower && sName.startsWith(targetSubLower.slice(0, 8)));
  });
  return foundSub ? String(foundSub.id || foundSub.subcategory_id || foundSub.sub_category_id || '') : trimmed;
};

const resolveEffectiveVideoClientId = ({ isSuperAdmin, isPrivate, uploadForm, selectedAdminId }) => {
  if (!isSuperAdmin) {
    return String(uploadForm.adminId || selectedAdminId || '').trim();
  }
  if (!isPrivate) return '0';
  const fallbackAdmin = selectedAdminId !== '0' ? selectedAdminId : '';
  return String(uploadForm.adminId || fallbackAdmin || '0').trim();
};

const attachTranscriptsAndSubtitles = (payload, { extractedSubtitles, extractedSubtitleTracks, extractedTranscripts, editingVideo }) => {
  const subtitles = extractedSubtitles || editingVideo?.subtitles;
  if (subtitles) payload.subtitles = subtitles;

  const tracks = extractedSubtitleTracks || editingVideo?.subtitleTracks || editingVideo?.subtitle_tracks;
  if (tracks) {
    payload.subtitleTracks = tracks;
    payload.subtitle_tracks = tracks;
  }

  if (extractedTranscripts) {
    payload.transcripts = extractedTranscripts;
    payload.transcript = extractedTranscripts.en || [];
  } else if (editingVideo?.transcripts || editingVideo?.transcript) {
    payload.transcripts = editingVideo.transcripts || (editingVideo.transcript ? { en: editingVideo.transcript } : null);
    payload.transcript = editingVideo.transcript || editingVideo.transcripts?.en || [];
  }
};

export const buildRegisterVideoPayload = async ({
  uploadForm,
  editingVideo,
  videoUrl,
  thumbnailUrl,
  extractedSubtitles,
  extractedSubtitleTracks,
  extractedTranscripts,
  extractedVideoId,
  subCategories,
  visibilities,
  languages,
  isSuperAdmin,
  isPrivate,
  selectedAdminId
}) => {
  const encryptedVideoUrl = await encryptUrl(videoUrl);
  const encryptedThumbnailUrl = await encryptUrl(thumbnailUrl);
  const resolvedSubCatId = resolveSubCategoryIdForVideo(uploadForm.subCategory, subCategories);

  const foundVis = findMatchingOption(visibilities, uploadForm.visibility, ['id'], ['name', 'visibility']);
  const visibilityId = foundVis ? String(foundVis.id) : String(uploadForm.visibility || '1');

  const foundLang = findMatchingOption(languages, uploadForm.languageId, ['id'], ['name', 'title', 'language_name']);
  const languageId = foundLang ? String(foundLang.id || foundLang.language_id || foundLang.code) : String(uploadForm.languageId || '1');

  const videoNotifMsg = `"${uploadForm.title}" has been ${editingVideo ? 'updated' : 'uploaded'}. Watch it now!`;
  const effectiveClientId = resolveEffectiveVideoClientId({ isSuperAdmin, isPrivate, uploadForm, selectedAdminId });
  const fallbackSource = uploadForm.uploadForClient ? 2 : 1;

  const registerPayload = {
    title: uploadForm.title,
    description: uploadForm.description,
    message: videoNotifMsg,
    notification_message: videoNotifMsg,
    notificationMessage: videoNotifMsg,
    category: uploadForm.category,
    subcategory_id: resolvedSubCatId,
    language_id: languageId,
    language: languageId,
    tags: uploadForm.tags,
    visibility: visibilityId,
    videoUrl: encryptedVideoUrl,
    thumbnailUrl: encryptedThumbnailUrl,
    formstep: editingVideo ? 'editVideo' : 'uploadVideo',
    client_id: effectiveClientId,
    upload_type: Boolean(uploadForm.uploadForClient),
    video_source: uploadForm.videoSource ?? fallbackSource
  };

  attachTranscriptsAndSubtitles(registerPayload, { extractedSubtitles, extractedSubtitleTracks, extractedTranscripts, editingVideo });
  if (extractedVideoId) {
    registerPayload.video_id = extractedVideoId;
    registerPayload.videoId = extractedVideoId;
  }
  if (isPrivate && !isSuperAdmin) registerPayload.plan_id = uploadForm.planId;
  if (editingVideo) {
    const vId = String(editingVideo.video_id || editingVideo.id || editingVideo.videoId || editingVideo._id || '');
    registerPayload.id = vId;
    registerPayload.video_id = vId;
    registerPayload.videoId = vId;
  }
  return registerPayload;
};

export const extractCreatedVideoId = (registerRes, editingVideo, extractedVideoId) => {
  let createdVideoId = null;
  if (registerRes && typeof registerRes === 'object') {
    const target = Array.isArray(registerRes) ? registerRes[0] : registerRes;
    if (target) {
      createdVideoId = target.id || target.video_id || target.videoId || target.vd_id || target.json?.id || target.json?.video_id || null;
    }
  }
  if (!createdVideoId && editingVideo) {
    createdVideoId = editingVideo.video_id || editingVideo.id || editingVideo.videoId || editingVideo._id;
  }
  return createdVideoId || extractedVideoId || null;
};

export const syncVideoTranscriptInBackground = async (targetVidId, targetFileId, targetFileName) => {
  try {
    const subRes = await api.videos.generateSubtitles(targetFileId, targetFileName);
    if (subRes?.subtitles && subRes?.transcripts) {
      const tracks = subRes.subtitleTracks || subRes.subtitle_tracks;
      await api.videos.updateTranscript({
        formstep: 'transcript',
        vd_id: String(targetVidId),
        id: String(targetVidId),
        video_id: String(targetFileId),
        videoId: String(targetFileId),
        fileId: String(targetFileId),
        subtitles: subRes.subtitles,
        subtitleTracks: tracks,
        subtitle_tracks: tracks,
        transcripts: subRes.transcripts,
        transcript: subRes.transcript || subRes.transcripts?.en || []
      });
    }
  } catch (bgErr) {
    logger.warn('[Transcription Background] Warning during background subtitle sync:', bgErr.message);
  }
};
