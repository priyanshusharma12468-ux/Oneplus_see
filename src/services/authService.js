import { apiFetch } from './apiClient.js';
import { isSupabaseClientConfigured, supabase } from './supabaseClient.js';

export const authService = {
  async username(mode,values) {
    const result=await apiFetch('/api/auth/'+mode,{method:'POST',body:JSON.stringify(values)});
    if(supabase){
      const {error}=await supabase.auth.setSession(result.session);
      if(error) throw error;
    }
    return result;
  },

  isConfigured() {
    return isSupabaseClientConfigured;
  },

  async getSession() {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data?.session || null;
  },

  async getAccessToken() {
    const session = await this.getSession();
    return session?.access_token || null;
  },

  async signUp({ email, password, fullName }) {
    if (!supabase) {
      return apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, fullName }),
      });
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName || email.split('@')[0] },
      },
    });
    if (error) throw error;
    return {
      user: data.user,
      session: data.session,
      requiresEmailConfirmation: Boolean(data.user && !data.session),
    };
  },

  async signIn({ email, password }) {
    if (!supabase) {
      return apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return { user: data.user, session: data.session };
  },

  async signOut() {
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    }
  },

  async fetchProfile() {
    return apiFetch('/api/auth/me');
  },

  async updateProfile(payload) {
    return apiFetch('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
