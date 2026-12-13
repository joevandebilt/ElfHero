using Assets.Scripts.Models.Events;
using Assets.Scripts.Objects;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;

namespace Assets.Scripts.Controllers
{
    public class LaneController : MonoBehaviour
    {
        public char LaneId;
        Vector3 centre;
        Vector3 halfExtents;
        Quaternion orientation;

        // Use this for initialization
        void Start()
        {
            var captureZone = gameObject.GetComponentInChildren<Volume>();
            var box = captureZone.GetComponent<BoxCollider>();

            centre = box.transform.TransformPoint(box.center);
            halfExtents = Vector3.Scale(box.size * 0.5f, box.transform.lossyScale);
            orientation = box.transform.rotation;

            EventController.instance.RegisterListener<LaneTriggerEvent>(HandleLaneEvent);
        }

        private void HandleLaneEvent(LaneTriggerEvent @event)
        {
            if (@event.LaneId == LaneId)
            {
                var hits = Physics.OverlapBox(centre, halfExtents, orientation, ~0, QueryTriggerInteraction.Collide);
                if (hits.Any())
                {
                    var results = new HashSet<Present>();
                    foreach (var collider in hits)
                    {
                        var present = collider.GetComponentInParent<Present>();
                        if (present != null)
                        {
                            results.Add(present);
                        }
                    }

                    if (results.Any())
                    {
                        var hit = results.OrderBy(r => r.BeatIndex).First();
                        var precision = Vector3.Distance(hit.transform.position, centre);
                        EventController.instance.Dispatch(new NoteHitEvent { LaneId = LaneId, Present = hit, Precision = precision });
                    }
                }
                EventController.instance.Dispatch(new NoteMissedEvent { LaneId = LaneId, Timestamp = 0 });
            }
        }

        // Update is called once per frame
        void Update()
        {

        }
    }
}