FROM python:3.13-slim

# Install Node.js v24
RUN apt-get update && apt-get install -y curl && \
    curl -fsSL https://deb.nodesource.com/setup_24.x | bash - && \
    apt-get install -y nodejs && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Python dependencies
COPY pyproject.toml ./
RUN pip install --no-cache-dir pyyaml python-dotenv watchdog

# Node.js dependencies
COPY mcp/package.json mcp/package-lock.json* mcp/
RUN cd mcp && npm install --production

# Copy application code
COPY orchestrator.py watchdog.py ./
COPY watchers/ watchers/
COPY mcp/ mcp/
COPY scripts/ scripts/
COPY AI_Employee_Vault/ AI_Employee_Vault/
COPY CLAUDE.md PERSONAL_AI_EMPLOYEE.md ./

# Environment defaults
ENV VAULT_PATH=/app/AI_Employee_Vault
ENV DEV_MODE=true
ENV LOG_LEVEL=INFO
ENV POLLING_INTERVAL=30
ENV MAX_RETRY_ATTEMPTS=3
ENV ZONE=cloud

# Health check
HEALTHCHECK --interval=60s --timeout=10s --retries=3 \
    CMD python -c "from pathlib import Path; assert Path('/app/AI_Employee_Vault/Logs').exists()"

CMD ["python", "orchestrator.py"]
