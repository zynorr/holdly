import type { ErrorCode } from '../errors';
import { AppError } from '../errors';
import { env } from '../env';

export interface FiberRpcErrorBody {
  code: number;
  message: string;
}

export interface FiberRpcResultBody {
  jsonrpc: '2.0';
  id: number;
  result?: unknown;
  error?: FiberRpcErrorBody;
}

const FIBER_RPC_URL: string = env.FIBER_RPC_URL;
const FIBER_TIMEOUT_MS: number = 10_000;

export type FiberHealth = { status: 'ok' | 'down' };

export async function checkFiberHealth(): Promise<FiberHealth> {
  try {
    await fiberRpc('node_info', {});
    return { status: 'ok' };
  } catch {
    return { status: 'down' };
  }
}

export async function fiberRpc<T>(method: string, params: unknown): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FIBER_TIMEOUT_MS);

  try {
    const response = await fetch(FIBER_RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AppError('FIBER_UNAVAILABLE', `Fiber RPC ${method} responded with status ${response.status}`, 503);
    }

    const body = (await response.json()) as FiberRpcResultBody;
    if (body.error) {
      throw new AppError('FIBER_UNAVAILABLE', `Fiber RPC ${method} failed: ${body.error.message}`, 503, body.error);
    }

    return body.result as T;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('FIBER_UNAVAILABLE', `Fiber RPC ${method} request failed`, 503, error);
  } finally {
    clearTimeout(timeout);
  }
}
