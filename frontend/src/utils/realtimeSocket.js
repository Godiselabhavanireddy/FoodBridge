import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client/dist/sockjs';

export function connectFoodBridgeSocket({
  userId,
  onNotification,
  onAvailabilityChange,
  onStatusChange,
}) {
  if (!userId) return () => {};

  const client = new Client({
    webSocketFactory: () => new SockJS('/ws'),
    reconnectDelay: 5000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    onConnect: () => {
      onStatusChange?.(true);

      client.subscribe(`/topic/notifications/${userId}`, (message) => {
        try {
          const payload = JSON.parse(message.body);
          onNotification?.(payload);
        } catch {
          // Ignore malformed frame
        }
      });

      client.subscribe('/topic/donations/available', (message) => {
        try {
          const payload = JSON.parse(message.body);
          onAvailabilityChange?.(payload);
        } catch {
          // Ignore malformed frame
        }
      });
    },
    onWebSocketClose: () => {
      onStatusChange?.(false);
    },
    onStompError: () => {
      onStatusChange?.(false);
    },
  });

  try {
    client.activate();
  } catch {
    onStatusChange?.(false);
  }

  return () => {
    try {
      client.deactivate();
    } catch {
      // Ignore cleanup errors
    }
  };
}
