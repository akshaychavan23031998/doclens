import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  executeWithGroundedAnswerRetry,
  GroundedAnswerProviderError,
  isRetryableGeminiStatus,
} from "../src/infrastructure/gemini/grounded-answer.client.js";

function providerError(
  status:
    number,
): Error & {
  status:
    number;
} {
  return Object.assign(
    new Error(
      `Provider failed with ${status}`,
    ),
    {
      status,
    },
  );
}

describe(
  "Gemini provider reliability",
  () => {
    it(
      "classifies transient HTTP statuses as retryable",
      () => {
        expect(
          isRetryableGeminiStatus(
            408,
          ),
        ).toBe(
          true,
        );

        expect(
          isRetryableGeminiStatus(
            429,
          ),
        ).toBe(
          true,
        );

        expect(
          isRetryableGeminiStatus(
            500,
          ),
        ).toBe(
          true,
        );

        expect(
          isRetryableGeminiStatus(
            502,
          ),
        ).toBe(
          true,
        );

        expect(
          isRetryableGeminiStatus(
            503,
          ),
        ).toBe(
          true,
        );

        expect(
          isRetryableGeminiStatus(
            504,
          ),
        ).toBe(
          true,
        );

        expect(
          isRetryableGeminiStatus(
            400,
          ),
        ).toBe(
          false,
        );

        expect(
          isRetryableGeminiStatus(
            401,
          ),
        ).toBe(
          false,
        );

        expect(
          isRetryableGeminiStatus(
            403,
          ),
        ).toBe(
          false,
        );
      },
    );

    it(
      "retries a transient provider failure and returns the later success",
      async () => {
        const operation =
          vi
            .fn()
            .mockRejectedValueOnce(
              providerError(
                503,
              ),
            )
            .mockResolvedValueOnce(
              "grounded answer",
            );

        const sleep =
          vi.fn(
            async () => {
              await Promise.resolve();
            },
          );

        const result =
          await executeWithGroundedAnswerRetry(
            operation,
            {
              maxAttempts:
                3,

              baseDelayMs:
                10,

              sleep,

              random:
                () => 0,
            },
          );

        expect(
          result,
        ).toBe(
          "grounded answer",
        );

        expect(
          operation,
        ).toHaveBeenCalledTimes(
          2,
        );

        expect(
          sleep,
        ).toHaveBeenCalledTimes(
          1,
        );

        expect(
          sleep,
        ).toHaveBeenCalledWith(
          10,
        );
      },
    );

    it(
      "uses exponential backoff before a later success",
      async () => {
        const operation =
          vi
            .fn()
            .mockRejectedValueOnce(
              providerError(
                503,
              ),
            )
            .mockRejectedValueOnce(
              providerError(
                503,
              ),
            )
            .mockResolvedValueOnce(
              "grounded answer",
            );

        const delays:
          number[] = [];

        const result =
          await executeWithGroundedAnswerRetry(
            operation,
            {
              maxAttempts:
                3,

              baseDelayMs:
                100,

              sleep:
                async (
                  delayMs,
                ) => {
                  delays.push(
                    delayMs,
                  );
                },

              random:
                () => 0,
            },
          );

        expect(
          result,
        ).toBe(
          "grounded answer",
        );

        expect(
          delays,
        ).toEqual([
          100,
          200,
        ]);
      },
    );

    it(
      "does not retry a non-retryable provider error",
      async () => {
        const operation =
          vi
            .fn()
            .mockRejectedValue(
              providerError(
                400,
              ),
            );

        const sleep =
          vi.fn(
            async () => {
              await Promise.resolve();
            },
          );

        await expect(
          executeWithGroundedAnswerRetry(
            operation,
            {
              maxAttempts:
                3,

              baseDelayMs:
                10,

              sleep,

              random:
                () => 0,
            },
          ),
        ).rejects.toEqual(
          expect.objectContaining({
            name:
              "GroundedAnswerProviderError",

            providerStatus:
              400,

            retryable:
              false,

            attempts:
              1,
          }),
        );

        expect(
          operation,
        ).toHaveBeenCalledTimes(
          1,
        );

        expect(
          sleep,
        ).not.toHaveBeenCalled();
      },
    );

    it(
      "stops after the configured maximum attempts",
      async () => {
        const operation =
          vi
            .fn()
            .mockRejectedValue(
              providerError(
                503,
              ),
            );

        const delays:
          number[] = [];

        let caught:
          unknown;

        try {
          await executeWithGroundedAnswerRetry(
            operation,
            {
              maxAttempts:
                3,

              baseDelayMs:
                10,

              sleep:
                async (
                  delayMs,
                ) => {
                  delays.push(
                    delayMs,
                  );
                },

              random:
                () => 0,
            },
          );
        } catch (
          error
        ) {
          caught =
            error;
        }

        expect(
          caught,
        ).toBeInstanceOf(
          GroundedAnswerProviderError,
        );

        expect(
          caught,
        ).toEqual(
          expect.objectContaining({
            providerStatus:
              503,

            retryable:
              true,

            attempts:
              3,
          }),
        );

        expect(
          operation,
        ).toHaveBeenCalledTimes(
          3,
        );

        expect(
          delays,
        ).toEqual([
          10,
          20,
        ]);
      },
    );
  },
);