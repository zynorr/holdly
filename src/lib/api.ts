import type { DealState } from '../features/deals/types';
import type { BrowserDeliveryManifest } from './encryptedDelivery';

export interface CreateDealRequest {
  title: string;
  description: string;
  clientName: string;
  clientEmail: string;
  amountUsd: string;
  deliveryDays: number;
}

export interface ApiDeal {
  id: string;
  publicId: string;
  creatorId: string;
  title: string;
  description: string;
  amountMinor: string;
  currency: string;
  settlementAsset: string;
  buyerEmail: string;
  buyerName: string;
  deadlineAt: string;
  reviewWindowHours: number;
  status: DealState;
  bondBps: number;
  bondAmountMinor: string;
  bondStatus: string;
  deliveryKeyStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDealResponse {
  deal: ApiDeal;
  fees: Record<string, number | string>;
  buyerToken: string;
  buyerTokenExpiresAt: string;
}

export interface VaultInvoiceProjection {
  role: 'PAYMENT' | 'BOND';
  paymentHash: string;
  invoiceString: string | null;
  settlementAsset: string;
  amountBaseUnits: string;
  state: string;
  expiresAt: string | null;
  receivedAt: string | null;
  tlcExpiryAt: string | null;
  holdDeadlineAt: string | null;
}

export interface VaultProjection {
  publicId: string;
  status: DealState;
  amountMinor: string;
  settlementAsset: string;
  bondBps: number;
  bondAmountMinor: string;
  bondStatus: string;
  bondFundingDeadlineAt: string | null;
  deliveryKeyStatus: string;
  deliveryDeadlineAt: string;
  paymentInvoice: VaultInvoiceProjection | null;
  bondInvoice: VaultInvoiceProjection | null;
  delivery: {
    fileName: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
    ciphertextHash: string | null;
    plaintextHash: string | null;
    ciphertextStored: boolean;
    manifest: BrowserDeliveryManifest | null;
  } | null;
  dispute: {
    reason: string | null;
    evidence: string | null;
    status: 'OPEN' | 'RESOLVED_RELEASE' | 'RESOLVED_REFUND';
    resolutionNote: string | null;
  } | null;
}

interface ApiErrorBody {
  error?: {
    message?: string;
  };
}

function envValue(name: 'VITE_API_BASE_URL' | 'VITE_CREATOR_API_TOKEN'): string | undefined {
  const value = import.meta.env[name];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function getApiBaseUrl(): string {
  return (envValue('VITE_API_BASE_URL') ?? '').replace(/\/$/, '');
}

export function hasCreatorApiToken(): boolean {
  return Boolean(envValue('VITE_CREATOR_API_TOKEN'));
}

export type ServerFiberMode = 'fiber' | 'simulated' | 'unknown';

let serverFiberMode: Promise<ServerFiberMode> | null = null;

/**
 * Reports whether this API is settling on a real Fiber node or with the
 * in-process simulated gateway, so the UI never implies live settlement when
 * there is none. Cached for the page lifetime.
 */
export function getServerFiberMode(): Promise<ServerFiberMode> {
  if (!serverFiberMode) {
    serverFiberMode = fetch(`${getApiBaseUrl()}/api/health`, { credentials: 'same-origin' })
      .then(async (response) => {
        if (!response.ok) return 'unknown' as const;
        const body = (await response.json()) as { fiberMode?: string };
        return body.fiberMode === 'simulated'
          ? ('simulated' as const)
          : body.fiberMode === 'fiber'
            ? ('fiber' as const)
            : ('unknown' as const);
      })
      .catch(() => 'unknown' as const);
  }
  return serverFiberMode;
}

const BUYER_TOKEN_STORAGE_PREFIX = 'holdly:buyer-token:';

/** The capability arrives in the URL fragment, which is never sent to the server. */
export function captureBuyerTokenFromHash(publicId: string): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return null;
  const params = new URLSearchParams(hash);
  const token = params.get('k');
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  rememberBuyerToken(publicId, token);
  return token;
}

export function rememberBuyerToken(publicId: string, token: string): void {
  try {
    window.sessionStorage.setItem(`${BUYER_TOKEN_STORAGE_PREFIX}${publicId}`, token);
  } catch {
    // Storage can be unavailable in private modes; the fragment still works for this page load.
  }
}

export function readBuyerToken(publicId: string): string | null {
  try {
    return window.sessionStorage.getItem(`${BUYER_TOKEN_STORAGE_PREFIX}${publicId}`);
  } catch {
    return null;
  }
}

function buyerHeaders(publicId: string): Record<string, string> {
  const token = readBuyerToken(publicId);
  return token ? { 'x-holdly-buyer-token': token } : {};
}

export interface CreatorSession {
  id: string;
  email: string;
  displayName: string | null;
  role: string;
}

export async function loginCreator(email: string, password: string): Promise<CreatorSession> {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/login`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await parseResponse<{ creator: CreatorSession }>(response);
  return body.creator;
}

/** Creates a creator account and signs it in with the returned session cookie. */
export async function registerCreator(input: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<CreatorSession> {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/register`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = await parseResponse<{ creator: CreatorSession }>(response);
  return body.creator;
}

export async function getCreatorSession(): Promise<CreatorSession | null> {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/session`, { credentials: 'same-origin' });
  if (response.status === 401) return null;
  const body = await parseResponse<{ creator: CreatorSession }>(response);
  return body.creator;
}

export async function logoutCreator(): Promise<void> {
  await fetch(`${getApiBaseUrl()}/api/auth/logout`, { method: 'POST', credentials: 'same-origin' });
}

/**
 * Live API access works through the httpOnly creator session cookie. The
 * VITE_CREATOR_API_TOKEN fallback remains for explicitly configured testnet
 * builds and is never required for the session flow.
 */
export function hasCreatorAccess(): Promise<boolean> {
  if (hasCreatorApiToken()) return Promise.resolve(true);
  return getCreatorSession()
    .then((session) => session !== null)
    .catch(() => false);
}

/**
 * Issues a fresh buyer capability for a deal the signed-in creator owns. The
 * previous link stops working immediately; the token is returned only once.
 */
export interface CreatorDealSummary {
  id: string;
  publicId: string;
  title: string;
  status: DealState;
  amountMinor: string;
  buyerName: string | null;
  deadlineAt: string;
  updatedAt: string;
  bondStatus: string;
  deliveryKeyStatus: string;
}

export async function getCreatorDeals(): Promise<CreatorDealSummary[]> {
  const token = envValue('VITE_CREATOR_API_TOKEN');
  const response = await fetch(`${getApiBaseUrl()}/api/deals`, {
    credentials: 'same-origin',
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  const body = await parseResponse<{ deals: CreatorDealSummary[] }>(response);
  return body.deals;
}

export async function rotateBuyerTokenForDeal(
  publicId: string,
): Promise<{ buyerToken: string; buyerTokenExpiresAt: string }> {
  const token = envValue('VITE_CREATOR_API_TOKEN');
  const response = await fetch(
    `${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/buyer-token`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: token ? { authorization: `Bearer ${token}` } : {},
    },
  );
  return parseResponse<{ buyerToken: string; buyerTokenExpiresAt: string }>(response);
}

async function parseResponse<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as T | ApiErrorBody | null;
  if (!response.ok) {
    const message = (body as ApiErrorBody | null)?.error?.message;
    throw new Error(message || `API request failed with status ${response.status}`);
  }
  return body as T;
}

export async function createDealDraft(input: CreateDealRequest): Promise<CreateDealResponse> {
  const token = envValue('VITE_CREATOR_API_TOKEN');

  const response = await fetch(`${getApiBaseUrl()}/api/deals`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(input),
  });

  return parseResponse<CreateDealResponse>(response);
}

export async function getPublicDeal(publicId: string): Promise<ApiDeal> {
  const response = await fetch(`${getApiBaseUrl()}/api/public/deals/${encodeURIComponent(publicId)}`, {
    credentials: 'same-origin',
    headers: buyerHeaders(publicId),
  });
  const body = await parseResponse<{ deal: ApiDeal }>(response);
  return body.deal;
}

export async function getVault(publicId: string): Promise<VaultProjection> {
  const response = await fetch(`${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/vault`, {
    credentials: 'same-origin',
    headers: buyerHeaders(publicId),
  });
  const body = await parseResponse<{ vault: VaultProjection }>(response);
  return body.vault;
}

export interface HostedPaymentSummary {
  publicId: string;
  role: 'PAYMENT' | 'BOND';
  amountBaseUnits: string;
  alreadySettled: boolean;
  invoiceState: string;
  paymentStatus: string | null;
}

/**
 * Pays an open invoice from the shared testnet payer node. A buyer capability
 * authorizes the payment invoice; the creator session authorizes the bond.
 */
export async function payHostedInvoice(
  publicId: string,
  role: 'PAYMENT' | 'BOND',
): Promise<{ payment: HostedPaymentSummary; vault: VaultProjection }> {
  const response = await fetch(
    `${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/vault/pay`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'content-type': 'application/json',
        ...buyerHeaders(publicId),
      },
      body: JSON.stringify({ role, confirm: true }),
    },
  );
  return parseResponse<{ payment: HostedPaymentSummary; vault: VaultProjection }>(response);
}

/** Buyer approval releases the payment and reveals the delivery key. */
export async function approveDeal(publicId: string): Promise<VaultProjection> {
  const response = await fetch(`${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/vault/approve`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: buyerHeaders(publicId),
  });
  const body = await parseResponse<{ vault: VaultProjection }>(response);
  return body.vault;
}

/** Buyer opens a dispute; funds remain locked during review. Evidence is text/links, not files. */
export async function openDealDispute(
  publicId: string,
  reason: string,
  evidence?: string,
): Promise<VaultProjection> {
  const response = await fetch(`${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/vault/dispute`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...buyerHeaders(publicId) },
    body: JSON.stringify({
      reason: reason.trim(),
      ...(evidence?.trim() ? { evidence: evidence.trim() } : {}),
    }),
  });
  const body = await parseResponse<{ vault: VaultProjection }>(response);
  return body.vault;
}

export interface OpenDisputeSummary {
  publicId: string;
  title: string;
  dealStatus: string;
  reason: string | null;
  evidence: string | null;
  createdAt: string;
}

/** Operator queue of unresolved disputes. */
export async function listOpenDisputes(token: string): Promise<OpenDisputeSummary[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/operator/disputes`, {
    credentials: 'same-origin',
    headers: operatorHeaders(token),
  });
  const body = await parseResponse<{ disputes: OpenDisputeSummary[] }>(response);
  return body.disputes;
}

function operatorHeaders(token: string): Record<string, string> {
  return { 'x-holdly-operator-token': token };
}

async function operatorAction(publicId: string, action: string, token: string, body?: unknown): Promise<VaultProjection> {
  const response = await fetch(
    `${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/vault/${action}`,
    {
      method: 'POST',
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...operatorHeaders(token) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    },
  );
  const parsed = await parseResponse<{ vault: VaultProjection }>(response);
  return parsed.vault;
}

export function refundDealAsOperator(publicId: string, token: string) {
  return operatorAction(publicId, 'refund', token);
}

export function releaseDealAsOperator(publicId: string, token: string) {
  return operatorAction(publicId, 'release', token);
}

export function seizeBondAsOperator(publicId: string, token: string) {
  return operatorAction(publicId, 'seize', token);
}

export function payBondToBuyerAsOperator(publicId: string, buyerInvoice: string, token: string) {
  return operatorAction(publicId, 'bond-payout', token, { buyerInvoice });
}

export function resolveDisputeAsOperator(
  publicId: string,
  resolution: 'release' | 'refund',
  note: string,
  token: string,
) {
  return operatorAction(publicId, 'dispute/resolve', token, {
    resolution,
    ...(note.trim() ? { note: note.trim() } : {}),
  });
}

export async function getDeliveryKey(publicId: string): Promise<string> {
  const response = await fetch(`${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/vault/delivery-key`, {
    cache: 'no-store',
    credentials: 'same-origin',
    headers: buyerHeaders(publicId),
  });
  const body = await parseResponse<{ deliveryKey: string }>(response);
  return body.deliveryKey;
}

export async function getDeliveryArtifact(publicId: string): Promise<ArrayBuffer> {
  const response = await fetch(
    `${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/vault/delivery-artifact`,
    { cache: 'no-store', credentials: 'same-origin', headers: buyerHeaders(publicId) },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
    throw new Error(body?.error?.message || `Artifact request failed with status ${response.status}`);
  }
  return response.arrayBuffer();
}

/** Creates the commitment-first payment hold. Only the owning creator may call it. */
export async function createPaymentHold(
  publicId: string,
  deliveryKeyCommitment: string,
): Promise<VaultProjection> {
  const token = envValue('VITE_CREATOR_API_TOKEN');
  const response = await fetch(
    `${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/vault/payment-hold`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ deliveryKeyCommitment }),
    },
  );
  const body = await parseResponse<{ vault: VaultProjection }>(response);
  return body.vault;
}

/** Creates the creator's separate delivery-bond hold after the buyer payment is received. */
export async function requestBondHold(publicId: string): Promise<VaultProjection> {
  const token = envValue('VITE_CREATOR_API_TOKEN');
  const response = await fetch(
    `${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/vault/bond-hold`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: token ? { authorization: `Bearer ${token}` } : {},
    },
  );
  const body = await parseResponse<{ vault: VaultProjection }>(response);
  return body.vault;
}

export async function submitEncryptedDelivery(
  publicId: string,
  deliveryKey: string,
  manifest: BrowserDeliveryManifest,
  ciphertextBase64: string,
  note: string,
): Promise<VaultProjection> {
  const token = envValue('VITE_CREATOR_API_TOKEN');

  const response = await fetch(`${getApiBaseUrl()}/api/deals/${encodeURIComponent(publicId)}/vault/delivery`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ deliveryKey, manifest, ciphertextBase64, note: note.trim() || undefined }),
  });

  const body = await parseResponse<{ vault: VaultProjection }>(response);
  return body.vault;
}