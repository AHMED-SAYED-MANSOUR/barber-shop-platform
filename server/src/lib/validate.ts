import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodTypeAny } from 'zod';
import { badRequest } from './errors.js';

type Part = 'body' | 'query' | 'params';

export function validate(schema: ZodTypeAny, part: Part = 'body') {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const value = schema.parse(req[part]);
      // Express 4 query/params are getters in some versions; assign defensively.
      Object.defineProperty(req, part, { value, writable: true, configurable: true });
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        next(badRequest('Validation failed', err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))));
        return;
      }
      next(err);
    }
  };
}

export const asyncHandler =
  <T extends (req: Request, res: Response, next: NextFunction) => Promise<unknown>>(fn: T) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
