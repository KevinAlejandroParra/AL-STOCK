 module.exports = {
    apps : [
      {
        name: "alstock-web",
        script: "node_modules/next/dist/bin/next",
        args: "start",
        cwd: "C:/Users/sopor/Desktop/AlStock/frontend",
        env: {
          NODE_ENV: "production",
          PORT: 3000
        }
      }
    ]
  }