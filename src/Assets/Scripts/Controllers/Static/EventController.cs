using Assets.Scripts.Controllers.Static;
using Assets.Scripts.Models.Events;
using System;
using System.Collections.Generic;

namespace Assets.Scripts.Controllers
{
    public class EventController : SingletonBehaviour<EventController>
    {
        private Dictionary<Type, List<Delegate>> _eventHandlers = new();
        private readonly object _lock = new object();

        public void RegisterListener<T>(Action<T> handler) where T : BaseEvent
        {
            lock (_lock)
            {
                var type = typeof(T);
                if (!_eventHandlers.ContainsKey(type))
                    _eventHandlers[type] = new List<Delegate>();

                _eventHandlers[type].Add(handler);
            }
        }

        public void UnregisterListener<T>(Action<T> handler) where T : BaseEvent
        {
            lock (_lock)
            {
                var type = typeof(T);
                if (_eventHandlers.TryGetValue(type, out var handlers))
                {
                    handlers.Remove(handler);
                    if (handlers.Count == 0)
                        _eventHandlers.Remove(type);
                }
            }
        }

        public void Dispatch<T>(T GameEvent) where T : BaseEvent
        {
            List<Delegate> handlersCopy;

            lock (_lock)
            {
                if (!_eventHandlers.TryGetValue(typeof(T), out var handlers))
                    return;

                // Copy so handlers can register/unregister safely during dispatch
                handlersCopy = new List<Delegate>(handlers);
            }

            // Invoke outside the lock
            foreach (var handler in handlersCopy)
            {
                ((Action<T>)handler)(GameEvent);
            }
        }
    }
}