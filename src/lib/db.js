/**
 * db.js — All Supabase database operations
 * Centralised so the quiz components stay clean.
 */
import { supabase } from './supabase';

// ─── PARTICIPANT ────────────────────────────────────────────────────────────

/**
 * Register a participant by name (upsert — safe to call on every login).
 * Returns { error } if something went wrong.
 */
export async function registerParticipant(name) {
  const { error } = await supabase
    .from('participants')
    .upsert({ name }, { onConflict: 'name', ignoreDuplicates: true });
  return { error };
}

// ─── WRONG QUESTIONS ────────────────────────────────────────────────────────

/**
 * Load the participant's current wrong-question IDs from the database.
 * Returns an array of question indices (integers).
 */
export async function loadWrongIds(name) {
  const { data, error } = await supabase
    .from('wrong_questions')
    .select('question_ids')
    .eq('participant_name', name)
    .maybeSingle();

  if (error) { console.error('loadWrongIds', error); return []; }
  return data?.question_ids || [];
}

/**
 * Save the participant's wrong-question IDs (full replace, called after each session).
 */
export async function saveWrongIds(name, ids) {
  const { error } = await supabase
    .from('wrong_questions')
    .upsert(
      { participant_name: name, question_ids: [...ids], updated_at: new Date().toISOString() },
      { onConflict: 'participant_name' }
    );
  if (error) console.error('saveWrongIds', error);
  return { error };
}

// ─── SESSIONS ───────────────────────────────────────────────────────────────

/**
 * Save a completed quiz session to the database.
 * @param {object} session
 *   name, scorePct, correct, wrong, skipped, total, mode, domainStats
 */
export async function saveSession({ name, scorePct, correct, wrong, skipped, total, mode, domainStats }) {
  const { error } = await supabase
    .from('sessions')
    .insert({
      participant_name: name,
      score_pct:        scorePct,
      correct,
      wrong,
      skipped,
      total,
      mode,
      domain_stats:     domainStats,
    });
  if (error) console.error('saveSession', error);
  return { error };
}

// ─── LEADERBOARD (instructor) ────────────────────────────────────────────────

/**
 * Fetch the full leaderboard view.
 * Returns an array of participant summary rows, ordered by best_score desc.
 */
export async function fetchLeaderboard() {
  const { data, error } = await supabase
    .from('leaderboard')
    .select('*');
  if (error) { console.error('fetchLeaderboard', error); return []; }
  return data || [];
}

/**
 * Fetch all individual sessions (for score-over-time charts).
 */
export async function fetchAllSessions() {
  const { data, error } = await supabase
    .from('sessions')
    .select('participant_name, score_pct, completed_at, mode')
    .order('completed_at', { ascending: true });
  if (error) { console.error('fetchAllSessions', error); return []; }
  return data || [];
}
