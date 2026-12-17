import { registerDecorator, type ValidationOptions } from 'class-validator';

/** Valida el formato `YYYY-MM-DD` y que sea una fecha real (rechaza `2026-02-30`). */
export function IsCalendarDate(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isCalendarDate',
      target: target.constructor,
      propertyName,
      options: {
        message: `${propertyName} debe ser una fecha válida con formato YYYY-MM-DD`,
        ...options,
      },
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
            return false;
          const date = new Date(`${value}T00:00:00Z`);
          return (
            !Number.isNaN(date.getTime()) &&
            date.toISOString().startsWith(value)
          );
        },
      },
    });
}
