# The machine of one person's computer (spec 113): Python with its office and chart libraries, LibreOffice
# without a screen, and bubblewrap to shut each program in.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-pip bubblewrap util-linux \
      libreoffice-calc-nogui libreoffice-writer-nogui libreoffice-impress-nogui \
      fonts-dejavu fonts-liberation fonts-noto-core poppler-utils \
  && pip3 install --break-system-packages --no-cache-dir \
      pandas==2.3.3 openpyxl==3.1.5 xlsxwriter==3.2.9 python-docx==1.2.0 python-pptx==1.0.2 \
      pypdf==6.4.0 pdfplumber==0.11.8 reportlab==4.4.5 matplotlib==3.10.7 pillow==12.0.0 \
  && rm -rf /var/lib/apt/lists/* /root/.cache
WORKDIR /opt/box
COPY package.json ./
COPY src ./src
RUN mkdir -p /data
ENV PORT=8000 BOX_DIR=/data/runs
EXPOSE 8000
CMD ["node", "--experimental-strip-types", "--no-warnings", "src/main.ts"]
