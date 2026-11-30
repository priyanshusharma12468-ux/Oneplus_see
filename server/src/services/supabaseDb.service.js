import { getSupabaseAdmin } from '../config/supabase.js';
import { ApiError } from '../utils/apiError.js';

export const dbService = {
  async getProfile(userId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error) {
      throw new ApiError(404, 'PROFILE_NOT_FOUND', 'User profile not found.');
    }
    return data;
  },

  async updateProfile(userId, updates) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) {
      throw new ApiError(400, 'PROFILE_UPDATE_FAILED', error.message);
    }
    return data;
  },

  async createScan({ id, userId, storagePath, mimeType, fileSize, prompt, intent, status = 'processing' }) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('scans')
      .insert({
        id,
        user_id: userId,
        storage_path: storagePath,
        mime_type: mimeType,
        file_size: fileSize,
        prompt: prompt || null,
        intent: intent || null,
        status,
      })
      .select('*')
      .single();

    if (error) {
      throw new ApiError(500, 'SCAN_CREATE_FAILED', error.message);
    }
    return data;
  },

  async updateScanStatus(userId, scanId, { status, intent }) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('scans')
      .update({
        ...(status ? { status } : {}),
        ...(intent ? { intent } : {}),
      })
      .eq('id', scanId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error) {
      throw new ApiError(500, 'SCAN_UPDATE_FAILED', error.message);
    }
    return data;
  },

  async createScanResult({
    scanId,
    userId,
    category,
    title,
    summary,
    details,
    agentsUsed,
    suggestedQuestions,
    confidence,
    sources,
    rawMetadata = {},
  }) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('scan_results')
      .insert({
        scan_id: scanId,
        user_id: userId,
        category,
        title,
        summary,
        details,
        agents_used: agentsUsed,
        suggested_questions: suggestedQuestions,
        confidence,
        sources,
        raw_metadata: rawMetadata,
      })
      .select('*')
      .single();

    if (error) {
      throw new ApiError(500, 'SCAN_RESULT_CREATE_FAILED', error.message);
    }
    return data;
  },

  async listScans(userId, { limit = 30, offset = 0 } = {}) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('scans')
      .select('*, scan_results(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      throw new ApiError(500, 'SCANS_LIST_FAILED', error.message);
    }
    return data || [];
  },

  async getScanById(userId, scanId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('scans')
      .select('*, scan_results(*), agent_logs(*)')
      .eq('id', scanId)
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      throw new ApiError(404, 'SCAN_NOT_FOUND', 'Scan record not found.');
    }
    return data;
  },

  async deleteScan(userId, scanId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('scans')
      .delete()
      .eq('id', scanId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error || !data) {
      throw new ApiError(404, 'SCAN_NOT_FOUND', 'Scan record not found.');
    }
    return data;
  },

  async createAgentLogs(logs = []) {
    if (!logs.length) return [];
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.from('agent_logs').insert(logs).select('*');
    if (error) {
      throw new ApiError(500, 'AGENT_LOGS_CREATE_FAILED', error.message);
    }
    return data || [];
  },

  async listAgentLogs(userId, { scanId, limit = 30 } = {}) {
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('agent_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (scanId) {
      query = query.eq('scan_id', scanId);
    }

    const { data, error } = await query;
    if (error) {
      throw new ApiError(500, 'AGENT_LOGS_LIST_FAILED', error.message);
    }
    return data || [];
  },

  async createConversation({ userId, scanId = null, title = 'Visual Assistant Chat' }) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('conversations')
      .insert({
        user_id: userId,
        scan_id: scanId,
        title,
      })
      .select('*')
      .single();

    if (error) {
      throw new ApiError(500, 'CONVERSATION_CREATE_FAILED', error.message);
    }
    return data;
  },

  async getConversation(userId, conversationId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      throw new ApiError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.');
    }
    return data;
  },

  async listConversations(userId, limit = 30) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('conversations')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new ApiError(500, 'CONVERSATIONS_LIST_FAILED', error.message);
    }
    return data || [];
  },

  async listMessages(userId, conversationId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new ApiError(500, 'MESSAGES_LIST_FAILED', error.message);
    }
    return data || [];
  },

  async createMessage({ conversationId, userId, role, content, attachmentScanId = null, metadata = {} }) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        user_id: userId,
        role,
        content,
        attachment_scan_id: attachmentScanId,
        metadata,
      })
      .select('*')
      .single();

    if (error) {
      throw new ApiError(500, 'MESSAGE_CREATE_FAILED', error.message);
    }

    await supabase
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('user_id', userId);

    return data;
  },

  async saveItem({ userId, scanId, scanResultId = null, notes = null, tags = [] }) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('saved_items')
      .upsert(
        {
          user_id: userId,
          scan_id: scanId,
          scan_result_id: scanResultId,
          notes,
          tags,
        },
        { onConflict: 'user_id,scan_id' }
      )
      .select('*, scans(*, scan_results(*))')
      .single();

    if (error) {
      throw new ApiError(500, 'SAVE_ITEM_FAILED', error.message);
    }
    return data;
  },

  async listSavedItems(userId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('saved_items')
      .select('*, scans(*, scan_results(*))')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new ApiError(500, 'LIST_SAVED_FAILED', error.message);
    }
    return data || [];
  },

  async deleteSavedItem(userId, savedId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('saved_items')
      .delete()
      .eq('id', savedId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error || !data) {
      throw new ApiError(404, 'SAVED_ITEM_NOT_FOUND', 'Saved item not found.');
    }
    return data;
  },
};
