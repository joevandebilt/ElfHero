using Assets.Scripts.Objects;

namespace Assets.Scripts.Models.Events
{
    public class NoteHitEvent : BaseEvent
    {
        public char LaneId;
        public float Precision;
        public Present Present;
    }
}
