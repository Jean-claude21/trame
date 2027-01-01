# The machine of one person's browser (spec 109): Chromium with its libraries, and the program beside it.
FROM mcr.microsoft.com/playwright:v1.66.1-noble
WORKDIR /opt/box
COPY package.json ./
RUN npm pkg delete devDependencies && npm install --omit=dev --no-audit --no-fund
COPY src ./src
RUN mkdir -p /data && chown pwuser:pwuser /data
USER pwuser
ENV PORT=8000 BOX_PROFILE=/data/profile
EXPOSE 8000
CMD ["node", "src/main.ts"]
