export default {
  poweredByHeader: false,
  ...(process.env.STATIC_EXPORT === "1" ? {output: "export", trailingSlash: true} : {})
};
