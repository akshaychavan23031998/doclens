"use client";

import {
  conversationListResponseSchema,
  conversationMessageResponseSchema,
  conversationResponseSchema,
  createConversationResponseSchema,
  type ConversationDetailDto,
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

    staleTime: 15_000,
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

    queryFn: async () => {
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
  documentId: string;
  title?: string;
}

export function useCreateConversationMutation() {
  const queryClient =
    useQueryClient();

  return useMutation({
    mutationFn: async ({
      documentId,
      title,
    }: CreateConversationVariables) => {
      const response =
        await apiRequest(
          "/api/v1/conversations",
          createConversationResponseSchema,
          {
            method: "POST",

            body: JSON.stringify({
              documentId,

              ...(title?.trim()
                ? {
                    title:
                      title.trim(),
                  }
                : {}),
            }),
          },
        );

      return response.data;
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey:
          conversationQueryKeys.lists(),
      });
    },
  });
}

interface AppendMessageVariables {
  conversationId: string;
  content: string;
}

export function useAppendMessageMutation() {
  const queryClient =
    useQueryClient();

  return useMutation({
    mutationFn: async ({
      conversationId,
      content,
    }: AppendMessageVariables) => {
      const response =
        await apiRequest(
          `/api/v1/conversations/${conversationId}/messages`,
          conversationMessageResponseSchema,
          {
            method: "POST",

            body: JSON.stringify({
              content,
            }),
          },
        );

      return response.data;
    },

    onSuccess: async (
      message,
      variables,
    ) => {
      queryClient.setQueryData<
        ConversationDetailDto
      >(
        conversationQueryKeys.detail(
          variables.conversationId,
        ),
        (current) => {
          if (!current) {
            return current;
          }

          const exists =
            current.messages.some(
              (item) =>
                item.id ===
                message.id,
            );

          if (exists) {
            return current;
          }

          return {
            ...current,

            messages: [
              ...current.messages,
              message,
            ],

            updatedAt:
              message.createdAt,
          };
        },
      );

      await queryClient.invalidateQueries({
        queryKey:
          conversationQueryKeys.lists(),
      });
    },
  });
}

export function useDeleteConversationMutation() {
  const queryClient =
    useQueryClient();

  return useMutation({
    mutationFn: async (
      conversationId: string,
    ) => {
      await apiRequestVoid(
        `/api/v1/conversations/${conversationId}`,
        {
          method: "DELETE",
        },
      );

      return conversationId;
    },

    onSuccess: async (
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