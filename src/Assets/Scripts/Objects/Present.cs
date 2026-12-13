using UnityEngine;

namespace Assets.Scripts.Objects
{
    public class Present : MonoBehaviour
    {
        public char Lane;
        public int BeatIndex;

        bool finished;
        Vector3 startPos;

        void Init(Vector3 start, Vector3 hit, double spawnAt, double hitAt)
        {

        }

        // Use this for initialization
        void Start()
        {

        }

        // Update is called once per frame
        void Update()
        {

        }

        public bool IsFinished() => finished;

        //public bool UpdatePosition(double songTime)
        //{
        //    if (finished) return false;

        //    double t = (songTime - spawnTime) / (hitTime - spawnTime);
        //    transform.position = Vector3.LerpUnclamped(startPos, hitPos, (float)t);

        //    // Past the hit point and not pressed: a miss
        //    return t <= 1.2;          // controller decides what to do when this returns false
        //}

        public void Hit()
        {
            //The note got captured - do the destroy animation
            finished = true;
        }

        public void Missed()
        {
            finished = true;
        }

        public void Destroy()
        {
            Destroy(this);
        }
    }
}