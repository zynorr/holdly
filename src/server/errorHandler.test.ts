import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from './errors';
import { errorHandler } from './http';

function createResponse() {
  const res = {
    headersSent: false,
    status: vi.fn(),
    json: vi.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

const request = { method: 'POST', path: '/api/auth/login', id: 'req-test' } as unknown as Request;
const next = vi.fn() as unknown as NextFunction;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('errorHandler', () => {
  it('returns a generic 500 while logging the real cause', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = createResponse();

    errorHandler(new Error('The table `public.Session` does not exist'), request, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'INTERNAL', message: 'Internal server error', requestId: 'req-test' },
    });

    const logged = JSON.parse(String(spy.mock.calls[0]?.[0])) as { detail: string; stack: string };
    expect(logged.detail).toContain('public.Session');
    expect(logged.stack).toContain('Error');
  });

  it('maps a malformed JSON body to 400 instead of 500', () => {
    const res = createResponse();
    const parseError = Object.assign(new SyntaxError('Unexpected token'), {
      type: 'entity.parse.failed',
    });

    errorHandler(parseError, request, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'request body is not valid JSON',
        requestId: 'req-test',
      },
    });
  });

  it('keeps AppError messages and does not log 4xx responses', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = createResponse();

    errorHandler(new AppError('UNAUTHORIZED', 'invalid email or password', 401), request, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'UNAUTHORIZED', message: 'invalid email or password', requestId: 'req-test' },
    });
    expect(spy).not.toHaveBeenCalled();
  });
});
