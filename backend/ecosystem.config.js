 module.exports = {
    apps : [
    {
      name: "alstock-api",
      script: "src/app.js",
      cwd: "C:/Users/sopor/Desktop/AlStock/backend",
      env: {
        NODE_ENV: "production",
      },
    },
    {
      name: "alstock-web",
      script: "node_modules/next/dist/bin/next",
      args: "start",
      cwd: "C:/Users/sopor/Desktop/AlStock/frontend",
      interpreter: "C:/Program Files/nodejs/node.exe",
      env: {
        NODE_ENV: "production",
      },
    },
    ]
  }
