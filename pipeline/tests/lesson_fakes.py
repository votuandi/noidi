from copy import deepcopy


class FakeGenerator:
    model = "fake"

    def __init__(self, responses: list[dict | Exception]):
        self.responses = list(responses)
        self.calls = []

    def complete(self, system: str, user: str, schema: dict | None = None) -> tuple[dict, dict]:
        self.calls.append((system, user))
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return deepcopy(response), {"input_tokens": 10, "output_tokens": 20}
