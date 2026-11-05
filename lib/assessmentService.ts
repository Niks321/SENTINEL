import type { User } from 'firebase/auth';

const baseUrl = process.env.EXPO_PUBLIC_SENTINEL_ASSESSMENT_API_URL?.replace(/\/$/, '');

export type AssessmentSource = 'distress' | 'report' | 'conversation';
export type AssessmentRequest = { source: AssessmentSource; incident_id: string; citizen_uid?: string };
export type ReviewAction = 'reviewed' | 'approved' | 'rejected';

async function callApi<T>(user: User, path: string, body?: object): Promise<T> {
  if (!baseUrl) throw new Error('Assessment API is not configured. Set EXPO_PUBLIC_SENTINEL_ASSESSMENT_API_URL and deploy the backend first.');
  const token = await user.getIdToken();
  const response = await fetch(`${baseUrl}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : `Assessment service returned ${response.status}.`);
  return result as T;
}

export const getIncidentAssessment = (user: User, request: AssessmentRequest) => callApi<Record<string, any>>(user, '/v1/assessments', request);
export const recordAssessmentReview = (user: User, request: AssessmentRequest & { action: ReviewAction; note?: string }) => callApi<{ status: string; action: ReviewAction }>(user, '/v1/assessments/review', request);
