const axios = require('axios');

class RateLimiter {
  constructor(config) {
    this.pyBaseUrl = config.PY_BASE_URL;
    this.maxRetries = 3;
    this.retryDelayMs = 2000;
  }

  async sendWithBackoff(url, data, attempt = 1) {
    try {
      const resp = await axios.post(url, data, { timeout: 60000 });
      return resp;
    } catch (err) {
      // Handle 503 (overloaded) with exponential backoff
      if (err.response?.status === 503 && attempt < this.maxRetries) {
        const delay = this.retryDelayMs * Math.pow(2, attempt - 1);
        console.warn(
          `[rate-limiter] System overloaded, retry ${attempt}/${this.maxRetries} after ${delay}ms`
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
        return this.sendWithBackoff(url, data, attempt + 1);
      }
      throw err;
    }
  }

  async generate(messages, _enableMemory = true) {
    const url = `${this.pyBaseUrl}/generate`;
    return this.sendWithBackoff(url, { messages });
  }
}

module.exports = RateLimiter;
