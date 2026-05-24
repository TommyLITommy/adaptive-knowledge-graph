import json
import redis
from typing import Optional, Dict

class GraphCache:
    def __init__(self, redis_url: str = "redis://localhost:6379"):
        try:
            self.redis = redis.from_url(redis_url)
        except:
            self.redis = None

    def cache_decompose_result(self, concept: str, depth: int, result: dict, ttl: int = 86400):
        if not self.redis:
            return

        key = f"decompose:{hash(concept)}:{depth}"
        self.redis.setex(key, ttl, json.dumps(result))

    def get_cached_result(self, concept: str, depth: int) -> Optional[dict]:
        if not self.redis:
            return None

        key = f"decompose:{hash(concept)}:{depth}"
        cached = self.redis.get(key)
        return json.loads(cached) if cached else None
