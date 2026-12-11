"use client";

import {
  conversationListResponseSchema,
  conversationResponseSchema,
  conversationTurnResponseSchema,
  createConversationResponseSchema,
  type ConversationDetailDto,
  type ConversationMessageDto,
} from "@doclens/contracts";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  apiRequest,
  apiRequestVoid,
} from "@/lib/api/browser-client";

export const conversationQueryKeys = {
  all: [
    "conversations",
  ] as const,

  lists: () =>
    [
      ...conversationQueryKeys.all,
      "list",
    ] as const,

  list: (
    page: number,
    limit: number,
  ) =>
    [
      ...conversationQueryKeys.lists(),
      page,
      limit,
    ] as const,

  details: () =>
    [
      ...conversationQueryKeys.all,
      "detail",
    ] as const,

  detail: (
    conversationId: string,
  ) =>
    [
      ...conversationQueryKeys.details(),
      conversationId,
    ] as const,
};

export function useConversationsQuery(
  page = 1,
  limit = 20,
) {
  return useQuery({
    queryKey:
      conversationQueryKeys.list(
        page,
        limit,
      ),

    queryFn: () =>
      apiRequest(
        `/api/v1/conversations?page=${page}&limit=${limit}`,
        conversationListResponseSchema,
      ),

    staleTime:
      15_000,
  });
}

export function useConversationQuery(
  conversationId: string,
) {
  return useQuery({
    queryKey:
      conversationQueryKeys.detail(
        conversationId,
      ),

    queryFn:
      async () => {
        const response =
          await apiRequest(
            `/api/v1/conversations/${conversationId}`,
            conversationResponseSchema,
          );

        return response.data;
      },

    enabled:
      conversationId.length >
      0,
  });
}

interface CreateConversationVariables {
  documentId:
    string;

  title?:
    string;
}

export function useCreateConversationMutation() {
  const queryClient =
    useQueryClient();

  return useMutation({
    mutationFn:
      async ({
        documentId,
        title,
      }: CreateConversationVariables) => {
        const response =
          await apiRequest(
            "/api/v1/conversations",
            createConversationResponseSchema,
            {
              method:
                "POST",

              body:
                JSON.stringify({
                  documentId,

                  ...(
                    title?.trim()
                      ? {
                          title:
                            title.trim(),
                        }
                      : {}
                  ),
                }),
            },
          );

        return response.data;
      },

    onSuccess:
      async () => {
        await queryClient.invalidateQueries({
          queryKey:
            conversationQueryKeys.lists(),
        });
      },
  });
}

interface AppendMessageVariables {
  conversationId:
    string;

  content:
    string;

  clientRequestId:
    string;
}

function appendMessages(
  current:
    ConversationDetailDto,

  messages:
    ConversationMessageDto[],
): ConversationDetailDto {
  const existingIds =
    new Set(
      current.messages.map(
        (
          message,
        ) =>
          message.id,
      ),
    );

  const newMessages =
    messages.filter(
      (
        message,
      ) =>
        !existingIds.has(
          message.id,
        ),
    );

  if (
    newMessages.length ===
    0
  ) {
    return current;
  }

  const updatedAt =
    newMessages[
      newMessages.length -
      1
    ]?.createdAt ??
    current.updatedAt;

  return {
    ...current,

    messages: [
      ...current.messages,
      ...newMessages,
    ],

    updatedAt,
  };
}

export function useAppendMessageMutation() {
  const queryClient =
    useQueryClient();

  return useMutation({
    mutationFn:
      async ({
        conversationId,
        content,
        clientRequestId,
      }: AppendMessageVariables) => {
        const response =
          await apiRequest(
            `/api/v1/conversations/${conversationId}/messages`,
            conversationTurnResponseSchema,
            {
              method:
                "POST",

              body:
                JSON.stringify({
                  content,
                  clientRequestId,
                }),
            },
          );

        return response.data;
      },

    onSuccess:
      async (
        turn,
        variables,
      ) => {
        queryClient.setQueryData<
          ConversationDetailDto
        >(
          conversationQueryKeys.detail(
            variables.conversationId,
          ),

          (
            current,
          ) => {
            if (
              !current
            ) {
              return current;
            }

            return appendMessages(
              current,
              [
                turn.userMessage,
                turn.assistantMessage,
              ],
            );
          },
        );

        await queryClient.invalidateQueries({
          queryKey:
            conversationQueryKeys.lists(),
        });
      },

    onError:
      async (
        _error,
        variables,
      ) => {
        /*
         * The USER message may already exist even
         * when answer generation fails.
         *
         * The caller retains clientRequestId so a
         * retry reuses that USER message instead
         * of creating a duplicate.
         */
        await queryClient.invalidateQueries({
          queryKey:
            conversationQueryKeys.detail(
              variables.conversationId,
            ),
        });
      },
  });
}

export function useDeleteConversationMutation() {
  const queryClient =
    useQueryClient();

  return useMutation({
    mutationFn:
      async (
        conversationId:
          string,
      ) => {
        await apiRequestVoid(
          `/api/v1/conversations/${conversationId}`,
          {
            method:
              "DELETE",
          },
        );

        return conversationId;
      },

    onSuccess:
      async (
        conversationId,
      ) => {
        queryClient.removeQueries({
          queryKey:
            conversationQueryKeys.detail(
              conversationId,
            ),
        });

        await queryClient.invalidateQueries({
          queryKey:
            conversationQueryKeys.lists(),
        });
      },
  });
}