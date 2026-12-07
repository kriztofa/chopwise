const ApiError = require('../utils/ApiError');

// validate({ body, query, params }) with zod schemas; replaces req parts with parsed values.
const validate = (schemas) => (req, _res, next) => {
  const details = [];
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      for (const i of result.error.issues) details.push({ field: [part, ...i.path].join('.'), message: i.message });
    } else if (part === 'query') {
      // Express 5 makes req.query a getter; store parsed copy separately.
      req.validatedQuery = result.data;
    } else {
      req[part] = result.data;
    }
  }
  if (details.length) return next(new ApiError(422, 'Validation failed', { details }));
  next();
};
module.exports = validate;
